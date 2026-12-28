"""Community Sports Booking - Flask + SQLite academic project."""
from __future__ import annotations

import base64
import io
import os
import re
import sqlite3
from datetime import date, datetime
from functools import wraps
from pathlib import Path

from flask import Flask, abort, flash, jsonify, redirect, render_template, request, session, url_for
from werkzeug.security import check_password_hash, generate_password_hash

try:
    import qrcode
except ImportError:  # QR display is optional; booking still works without it.
    qrcode = None

BASE_DIR = Path(__file__).resolve().parent
DB_PATH = BASE_DIR / "sports_booking.db"
SLOTS = [
    "06:00 AM - 07:00 AM", "07:00 AM - 08:00 AM", "08:00 AM - 09:00 AM",
    "04:00 PM - 05:00 PM", "05:00 PM - 06:00 PM", "06:00 PM - 07:00 PM",
    "07:00 PM - 08:00 PM",
]

app = Flask(__name__)
app.config.update(
    SECRET_KEY=os.environ.get("SECRET_KEY", "dev-only-change-this-secret-key"),
    SESSION_COOKIE_HTTPONLY=True,
    SESSION_COOKIE_SAMESITE="Lax",
)


def connect_db():
    con = sqlite3.connect(DB_PATH, timeout=10)
    con.row_factory = sqlite3.Row
    con.execute("PRAGMA foreign_keys = ON")
    return con


def init_db():
    with connect_db() as con:
        con.executescript("""
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            email TEXT NOT NULL UNIQUE,
            password TEXT NOT NULL,
            role TEXT NOT NULL DEFAULT 'user' CHECK(role IN ('user','admin'))
        );
        CREATE TABLE IF NOT EXISTS grounds (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            sport TEXT NOT NULL,
            location TEXT NOT NULL,
            price REAL NOT NULL CHECK(price > 0),
            description TEXT NOT NULL DEFAULT '',
            image TEXT NOT NULL DEFAULT ''
        );
        CREATE TABLE IF NOT EXISTS bookings (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL REFERENCES users(id),
            ground_id INTEGER NOT NULL REFERENCES grounds(id),
            booking_date TEXT NOT NULL,
            slot TEXT NOT NULL,
            amount REAL NOT NULL CHECK(amount >= 0),
            status TEXT NOT NULL DEFAULT 'Confirmed' CHECK(status IN ('Confirmed','Cancelled')),
            created_at TEXT NOT NULL
        );
        """)
        # Migrate databases made by the earlier prototype, which had a table-level
        # UNIQUE constraint that incorrectly prevented reusing cancelled slots.
        table_sql = con.execute("SELECT sql FROM sqlite_master WHERE type='table' AND name='bookings'").fetchone()[0]
        if "UNIQUE(ground_id,booking_date,slot)" in table_sql.replace(" ", ""):
            con.executescript("""
            ALTER TABLE bookings RENAME TO bookings_old;
            CREATE TABLE bookings (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER NOT NULL REFERENCES users(id),
                ground_id INTEGER NOT NULL REFERENCES grounds(id),
                booking_date TEXT NOT NULL,
                slot TEXT NOT NULL,
                amount REAL NOT NULL CHECK(amount >= 0),
                status TEXT NOT NULL DEFAULT 'Confirmed' CHECK(status IN ('Confirmed','Cancelled')),
                created_at TEXT NOT NULL
            );
            INSERT INTO bookings(id,user_id,ground_id,booking_date,slot,amount,status,created_at)
            SELECT id,user_id,ground_id,booking_date,slot,amount,status,created_at FROM bookings_old;
            DROP TABLE bookings_old;
            """)
        con.execute("CREATE UNIQUE INDEX IF NOT EXISTS uq_active_booking_slot ON bookings(ground_id, booking_date, slot) WHERE status='Confirmed'")
        if not con.execute("SELECT 1 FROM users WHERE email=?", ("admin@sports.com",)).fetchone():
            con.execute(
                "INSERT INTO users(name,email,password,role) VALUES(?,?,?,?)",
                ("Administrator", "admin@sports.com", generate_password_hash("Admin@123"), "admin"),
            )
        if con.execute("SELECT COUNT(*) FROM grounds").fetchone()[0] == 0:
            con.executemany(
                "INSERT INTO grounds(name,sport,location,price,description,image) VALUES(?,?,?,?,?,?)",
                [
                    ("Greenfield Cricket Arena", "Cricket", "Tumakuru", 800, "Practice and match-ready cricket ground", "cricket"),
                    ("Champions Football Turf", "Football", "Tumakuru", 1200, "Synthetic football turf for friends and teams", "football"),
                    ("Panash Badminton Court", "Badminton", "Tumakuru", 350, "Indoor badminton court with lighting", "badminton"),
                    ("City Basketball Court", "Basketball", "Tumakuru", 500, "Community basketball court", "basketball"),
                    ("Community Indoor Hall", "Indoor Hall", "Tumakuru", 700, "Multi-purpose indoor sports facility", "indoor"),
                ],
            )


def get_user():
    user_id = session.get("user_id")
    if not user_id:
        return None
    with connect_db() as con:
        return con.execute("SELECT id,name,email,role FROM users WHERE id=?", (user_id,)).fetchone()


def login_required(fn):
    @wraps(fn)
    def wrapped(*args, **kwargs):
        if not get_user():
            flash("Please log in to continue.", "error")
            return redirect(url_for("login"))
        return fn(*args, **kwargs)
    return wrapped


def admin_required(fn):
    @wraps(fn)
    def wrapped(*args, **kwargs):
        user = get_user()
        if not user or user["role"] != "admin":
            flash("Admin access is required.", "error")
            return redirect(url_for("login"))
        return fn(*args, **kwargs)
    return wrapped


@app.context_processor
def inject_user():
    return {"current_user": get_user()}


@app.route("/")
def home():
    search = request.args.get("q", "").strip()
    with connect_db() as con:
        if search:
            grounds = con.execute(
                "SELECT * FROM grounds WHERE name LIKE ? OR sport LIKE ? OR location LIKE ? ORDER BY id DESC",
                (f"%{search}%", f"%{search}%", f"%{search}%"),
            ).fetchall()
        else:
            grounds = con.execute("SELECT * FROM grounds ORDER BY id DESC").fetchall()
    return render_template("index.html", grounds=grounds)


@app.route("/register", methods=["GET", "POST"])
def register():
    if request.method == "POST":
        name = request.form.get("name", "").strip()
        email = request.form.get("email", "").strip().lower()
        password = request.form.get("password", "")
        if len(name) < 2 or not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", email):
            flash("Enter a valid name and email address.", "error")
        elif len(password) < 6:
            flash("Password must contain at least 6 characters.", "error")
        else:
            try:
                with connect_db() as con:
                    cur = con.execute(
                        "INSERT INTO users(name,email,password) VALUES(?,?,?)",
                        (name, email, generate_password_hash(password)),
                    )
                    session.clear()
                    session["user_id"] = cur.lastrowid
                flash("Account created successfully. Welcome!", "success")
                return redirect(url_for("home"))
            except sqlite3.IntegrityError:
                flash("This email address is already registered.", "error")
    return render_template("auth.html", mode="register")


@app.route("/login", methods=["GET", "POST"])
def login():
    if request.method == "POST":
        email = request.form.get("email", "").strip().lower()
        password = request.form.get("password", "")
        with connect_db() as con:
            user = con.execute("SELECT * FROM users WHERE email=?", (email,)).fetchone()
        if user and check_password_hash(user["password"], password):
            session.clear()
            session["user_id"] = user["id"]
            return redirect(url_for("admin") if user["role"] == "admin" else url_for("home"))
        flash("Invalid email or password.", "error")
    return render_template("auth.html", mode="login")


@app.post("/logout")
def logout():
    session.clear()
    flash("You have been logged out.", "success")
    return redirect(url_for("home"))


@app.route("/book/<int:ground_id>", methods=["GET", "POST"])
@login_required
def book(ground_id):
    with connect_db() as con:
        ground = con.execute("SELECT * FROM grounds WHERE id=?", (ground_id,)).fetchone()
        if not ground:
            abort(404)
        if request.method == "POST":
            booking_date = request.form.get("booking_date", "")
            slot = request.form.get("slot", "")
            try:
                selected_date = date.fromisoformat(booking_date)
            except ValueError:
                selected_date = None
            if not selected_date or selected_date < date.today():
                flash("Choose a valid date from today onwards.", "error")
            elif slot not in SLOTS:
                flash("Choose a valid time slot.", "error")
            else:
                try:
                    cur = con.execute(
                        "INSERT INTO bookings(user_id,ground_id,booking_date,slot,amount,status,created_at) VALUES(?,?,?,?,?,'Confirmed',?)",
                        (session["user_id"], ground_id, booking_date, slot, ground["price"], datetime.now().isoformat(timespec="seconds")),
                    )
                    booking_id = cur.lastrowid
                    return redirect(url_for("confirmation", booking_id=booking_id))
                except sqlite3.IntegrityError:
                    flash("That slot has already been booked. Please select another.", "error")
        booked_rows = con.execute(
            "SELECT booking_date,slot FROM bookings WHERE ground_id=? AND status='Confirmed'",
            (ground_id,),
        ).fetchall()
    unavailable = [f"{r['booking_date']}|{r['slot']}" for r in booked_rows]
    return render_template("book.html", ground=ground, unavailable=unavailable,
                           today=date.today().isoformat(), slots=SLOTS)


@app.route("/confirmation/<int:booking_id>")
@login_required
def confirmation(booking_id):
    with connect_db() as con:
        booking = con.execute(
            """SELECT b.*,g.name AS ground_name,g.location,u.name AS customer
               FROM bookings b JOIN grounds g ON g.id=b.ground_id
               JOIN users u ON u.id=b.user_id WHERE b.id=? AND b.user_id=?""",
            (booking_id, session["user_id"]),
        ).fetchone()
    if not booking:
        abort(404)
    qr_image = None
    qr_data = f"COMMUNITY SPORTS | Booking CS-{booking['id']} | {booking['ground_name']} | {booking['booking_date']} | {booking['slot']}"
    if qrcode:
        image = qrcode.make(qr_data)
        buffer = io.BytesIO()
        image.save(buffer, format="PNG")
        qr_image = base64.b64encode(buffer.getvalue()).decode("ascii")
    return render_template("confirmation.html", booking=booking, qr_image=qr_image, qr_data=qr_data)


@app.route("/my-bookings")
@login_required
def my_bookings():
    with connect_db() as con:
        bookings = con.execute(
            """SELECT b.*,g.name AS ground_name,g.sport FROM bookings b
               JOIN grounds g ON g.id=b.ground_id WHERE b.user_id=? ORDER BY b.booking_date DESC,b.id DESC""",
            (session["user_id"],),
        ).fetchall()
    return render_template("my_bookings.html", bookings=bookings)


@app.post("/booking/cancel/<int:booking_id>")
@login_required
def user_cancel_booking(booking_id):
    with connect_db() as con:
        con.execute(
            "UPDATE bookings SET status='Cancelled' WHERE id=? AND user_id=? AND status='Confirmed'",
            (booking_id, session["user_id"]),
        )
    flash("Booking cancellation processed.", "success")
    return redirect(url_for("my_bookings"))


@app.route("/admin")
@admin_required
def admin():
    with connect_db() as con:
        stats = {
            "grounds": con.execute("SELECT COUNT(*) FROM grounds").fetchone()[0],
            "bookings": con.execute("SELECT COUNT(*) FROM bookings").fetchone()[0],
            "users": con.execute("SELECT COUNT(*) FROM users WHERE role='user'").fetchone()[0],
            "revenue": con.execute("SELECT COALESCE(SUM(amount),0) FROM bookings WHERE status='Confirmed'").fetchone()[0],
        }
        bookings = con.execute(
            """SELECT b.*,g.name AS ground_name,u.name AS customer,u.email FROM bookings b
               JOIN grounds g ON g.id=b.ground_id JOIN users u ON u.id=b.user_id ORDER BY b.id DESC"""
        ).fetchall()
        grounds = con.execute("SELECT * FROM grounds ORDER BY id DESC").fetchall()
    return render_template("admin.html", stats=stats, bookings=bookings, grounds=grounds)


@app.post("/admin/ground")
@admin_required
def add_ground():
    name = request.form.get("name", "").strip()
    sport = request.form.get("sport", "").strip()
    location = request.form.get("location", "").strip()
    description = request.form.get("description", "").strip()
    try:
        price = float(request.form.get("price", "0"))
    except ValueError:
        price = 0
    if not name or not sport or not location or price <= 0:
        flash("Enter a facility name, sport, location and a price greater than zero.", "error")
    else:
        with connect_db() as con:
            con.execute(
                "INSERT INTO grounds(name,sport,location,price,description,image) VALUES(?,?,?,?,?,?)",
                (name, sport, location, price, description, sport.lower().replace(" ", "")),
            )
        flash("Facility added successfully.", "success")
    return redirect(url_for("admin"))


@app.post("/admin/cancel/<int:booking_id>")
@admin_required
def cancel_booking(booking_id):
    with connect_db() as con:
        con.execute("UPDATE bookings SET status='Cancelled' WHERE id=?", (booking_id,))
    flash("Booking cancelled.", "success")
    return redirect(url_for("admin"))


@app.get("/api/availability")
def availability():
    ground_id = request.args.get("ground_id", type=int)
    booking_date = request.args.get("date", "")
    if not ground_id or not booking_date:
        return jsonify({"error": "ground_id and date are required", "booked": []}), 400
    try:
        date.fromisoformat(booking_date)
    except ValueError:
        return jsonify({"error": "date must use YYYY-MM-DD", "booked": []}), 400
    with connect_db() as con:
        exists = con.execute("SELECT 1 FROM grounds WHERE id=?", (ground_id,)).fetchone()
        if not exists:
            return jsonify({"error": "facility not found", "booked": []}), 404
        rows = con.execute(
            "SELECT slot FROM bookings WHERE ground_id=? AND booking_date=? AND status='Confirmed'",
            (ground_id, booking_date),
        ).fetchall()
    return jsonify({"booked": [row["slot"] for row in rows]})


@app.route("/about")
def about():
    return render_template("about.html")


# Initialize database on startup so `python app.py` works immediately.
init_db()

if __name__ == "__main__":
    # Local development only. Do not expose Flask debug mode on the public internet.
    app.run(host="127.0.0.1", port=5000, debug=True)
