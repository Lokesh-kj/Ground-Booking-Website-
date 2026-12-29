
/* ==========================================
   SLN SPORTSBOOK - COMPLETE APP.JS
========================================== */

const ADMIN_PASSWORD = "loki1030";

const STORAGE_KEY = "slnSportsBookings";

let selectedVenue = null;
let selectedSeats = [];
let selectedSnacks = [];
let currentBooking = null;

// ==========================================
// STADIUM DATA
// ==========================================

const venues = [
  {
    id: 1,
    name: "M. Chinnaswamy Stadium",
    state: "Karnataka",
    city: "Bengaluru",
    sport: "Cricket",
    price: 200,
    image: "https://images.unsplash.com/photo-1540747913346-19e32dc3e97e?w=900"
  },
  {
    id: 2,
    name: "Sree Kanteerava Stadium",
    state: "Karnataka",
    city: "Bengaluru",
    sport: "Football",
    price: 150,
    image: "https://images.unsplash.com/photo-1522778119026-d647f0596c20?w=900"
  },
  {
    id: 3,
    name: "Jawaharlal Nehru Stadium",
    state: "Kerala",
    city: "Kochi",
    sport: "Football",
    price: 180,
    image: "https://images.unsplash.com/photo-1574629810360-7efbbe195018?w=900"
  },
  {
    id: 4,
    name: "Eden Gardens",
    state: "West Bengal",
    city: "Kolkata",
    sport: "Cricket",
    price: 250,
    image: "https://images.unsplash.com/photo-1531415074968-036ba1b575da?w=900"
  },
  {
    id: 5,
    name: "Indira Gandhi Arena",
    state: "Delhi",
    city: "New Delhi",
    sport: "Badminton",
    price: 120,
    image: "https://images.unsplash.com/photo-1626224583764-f87db24ac4ea?w=900"
  },
  {
    id: 6,
    name: "Jawaharlal Nehru Stadium",
    state: "Tamil Nadu",
    city: "Chennai",
    sport: "Multi-Sport",
    price: 220,
    image: "https://images.unsplash.com/photo-1461896836934-ffe607ba8211?w=900"
  }
];

// ==========================================
// SEAT AND SNACK DATA
// ==========================================

const seatCategories = [
  { name: "GENERAL", price: 100 },
  { name: "PREMIUM", price: 200 },
  { name: "VIP", price: 350 }
];

const snacks = [
  { id: "popcorn", name: "Popcorn", price: 80, emoji: "🍿" },
  { id: "burger", name: "Burger", price: 120, emoji: "🍔" },
  { id: "pizza", name: "Pizza", price: 180, emoji: "🍕" },
  { id: "drink", name: "Cold Drink", price: 50, emoji: "🥤" },
  { id: "fries", name: "French Fries", price: 90, emoji: "🍟" },
  { id: "sandwich", name: "Sandwich", price: 100, emoji: "🥪" }
];

// ==========================================
// STORAGE
// ==========================================

function getBookings() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || [];
  } catch {
    return [];
  }
}

function saveBookings(bookings) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(bookings));
}

// ==========================================
// PAGE NAVIGATION
// ==========================================

function showPage(pageId) {
  document.querySelectorAll(".page").forEach(page => {
    page.classList.remove("active");
  });

  const page = document.getElementById(pageId);

  if (page) {
    page.classList.add("active");
  }

  if (pageId === "bookings") {
    renderBookings();
  }

  if (pageId === "admin") {
    openAdmin();
  }

  window.scrollTo({ top: 0, behavior: "smooth" });
}

// ==========================================
// STADIUM FILTERS
// ==========================================

function loadStates() {
  const stateFilter = document.getElementById("stateFilter");

  if (!stateFilter) return;

  [...new Set(venues.map(v => v.state))].sort().forEach(state => {
    const option = document.createElement("option");
    option.value = state;
    option.textContent = state;
    stateFilter.appendChild(option);
  });
}

function updateCities() {
  const state = document.getElementById("stateFilter").value;
  const cityFilter = document.getElementById("cityFilter");

  cityFilter.innerHTML = '<option value="">Select City</option>';

  const cities = [...new Set(
    venues
      .filter(v => !state || v.state === state)
      .map(v => v.city)
  )].sort();

  cities.forEach(city => {
    const option = document.createElement("option");
    option.value = city;
    option.textContent = city;
    cityFilter.appendChild(option);
  });

  renderVenues();
}

function renderVenues() {
  const grid = document.getElementById("venueGrid");

  if (!grid) return;

  const search = document.getElementById("searchFilter").value.toLowerCase();
  const state = document.getElementById("stateFilter").value;
  const city = document.getElementById("cityFilter").value;
  const sport = document.getElementById("sportFilter").value;

  const filtered = venues.filter(v =>
    v.name.toLowerCase().includes(search) &&
    (!state || v.state === state) &&
    (!city || v.city === city) &&
    (!sport || v.sport === sport)
  );

  document.getElementById("venueCount").textContent =
    filtered.length + " Stadiums";

  grid.innerHTML = "";

  if (filtered.length === 0) {
    grid.innerHTML = "<p>No stadiums found.</p>";
    return;
  }

  filtered.forEach(venue => {
    const card = document.createElement("div");
    card.className = "stadium-card";

    card.innerHTML = `
      <img src="${venue.image}" alt="${venue.name}"
           onerror="this.style.display='none'">

      <div class="stadium-card-content">
        <h3>${venue.name}</h3>
        <p>📍 ${venue.city}, ${venue.state}</p>
        <p>🏆 ${venue.sport}</p>
        <h3>₹${venue.price} onwards</h3>

        <button type="button" class="book-btn">
          Book Now
        </button>
      </div>
    `;

    card.querySelector("button").addEventListener("click", () => {
      openBooking(venue.id);
    });

    grid.appendChild(card);
  });
}

// ==========================================
// OPEN BOOKING
// ==========================================

function openBooking(venueId) {
  selectedVenue = venues.find(v => v.id === venueId);

  if (!selectedVenue) return;

  selectedSeats = [];
  selectedSnacks = [];

  document.getElementById("modalVenueName").textContent =
    selectedVenue.name;

  document.getElementById("bookingForm").reset();

  document.getElementById("bookingModal").style.display = "flex";

  const dateInput = document.getElementById("bookingDate");

  const today = new Date();
  const localDate = [
    today.getFullYear(),
    String(today.getMonth() + 1).padStart(2, "0"),
    String(today.getDate()).padStart(2, "0")
  ].join("-");

  dateInput.min = localDate;

  renderSeatCategories();
  renderSeats();
  renderSnacks();
  updateTotal();
  createStadium3D();
}

// ==========================================
// SEAT CATEGORIES
// ==========================================

function renderSeatCategories() {
  const container = document.getElementById("seatCategoryInfo");

  container.innerHTML = seatCategories.map(category => `
    <div class="seat-category">
      <strong>${category.name}</strong>
      <span>₹${category.price}</span>
    </div>
  `).join("");
}

// ==========================================
// SEAT AVAILABILITY
// ==========================================

function getBookedSeats() {
  if (!selectedVenue) return [];

  const date = document.getElementById("bookingDate").value;
  const slot = document.getElementById("bookingSlot").value;

  if (!date || !slot) return [];

  return getBookings()
    .filter(b =>
      b.venueId === selectedVenue.id &&
      b.date === date &&
      b.slot === slot &&
      b.status !== "Cancelled"
    )
    .flatMap(b => b.seats);
}

function renderSeats() {
  const grid = document.getElementById("seatGrid");

  if (!grid || !selectedVenue) return;

  const bookedSeats = getBookedSeats();

  grid.innerHTML = "";

  seatCategories.forEach(category => {
    const heading = document.createElement("h4");
    heading.textContent = category.name + " - ₹" + category.price;
    grid.appendChild(heading);

    const row = document.createElement("div");
    row.className = "seat-row";

    for (let i = 1; i <= 10; i++) {
      const seatId = category.name + "-" + i;

      const button = document.createElement("button");
      button.type = "button";
      button.textContent = i;
      button.className = "seat";

      if (bookedSeats.includes(seatId)) {
        button.disabled = true;
        button.classList.add("booked");
      }

      if (selectedSeats.includes(seatId)) {
        button.classList.add("selected");
      }

      button.addEventListener("click", () => {
        toggleSeat(seatId);
      });

      row.appendChild(button);
    }

    grid.appendChild(row);
  });

  updateSelectedSeats();
}

function toggleSeat(seatId) {
  if (selectedSeats.includes(seatId)) {
    selectedSeats = selectedSeats.filter(s => s !== seatId);
  } else {
    selectedSeats.push(seatId);
  }

  renderSeats();
  updateTotal();
}

function updateSelectedSeats() {
  document.getElementById("selectedSeats").textContent =
    selectedSeats.length ? selectedSeats.join(", ") : "None";
}

// ==========================================
// SNACK MENU
// ==========================================

function renderSnacks() {
  const menu = document.getElementById("snackMenu");

  menu.innerHTML = "";

  snacks.forEach(snack => {
    const item = document.createElement("div");
    item.className = "snack-item";

    item.innerHTML = `
      <span>${snack.emoji} ${snack.name}</span>
      <strong>₹${snack.price}</strong>
      <button type="button">Add</button>
    `;

    item.querySelector("button").addEventListener("click", () => {
      const existing = selectedSnacks.find(s => s.id === snack.id);

      if (existing) {
        existing.quantity++;
      } else {
        selectedSnacks.push({
          ...snack,
          quantity: 1
        });
      }

      renderSnacks();
      updateTotal();
    });

    const quantity = selectedSnacks.find(s => s.id === snack.id);

    if (quantity) {
      item.querySelector("button").textContent =
        "Added: " + quantity.quantity;

      item.querySelector("button").addEventListener("contextmenu", e => {
        e.preventDefault();
        quantity.quantity--;

        if (quantity.quantity <= 0) {
          selectedSnacks = selectedSnacks.filter(s => s.id !== snack.id);
        }

        renderSnacks();
        updateTotal();
      });
    }

    menu.appendChild(item);
  });
}

// ==========================================
// TOTAL CALCULATION
// ==========================================

function getSeatTotal() {
  return selectedSeats.reduce((total, seat) => {
    const category = seat.split("-")[0];
    const data = seatCategories.find(c => c.name === category);
    return total + (data ? data.price : 0);
  }, 0);
}

function getSnackTotal() {
  return selectedSnacks.reduce((total, snack) => {
    return total + snack.price * snack.quantity;
  }, 0);
}

function updateTotal() {
  const seatTotal = getSeatTotal();
  const snackTotal = getSnackTotal();

  document.getElementById("seatTotal").textContent =
    "₹" + seatTotal;

  document.getElementById("snackTotal").textContent =
    "₹" + snackTotal;

  document.getElementById("grandTotal").textContent =
    "₹" + (seatTotal + snackTotal);
}

// ==========================================
// CONFIRM BOOKING
// ==========================================

document.getElementById("bookingForm").addEventListener("submit", function(e) {
  e.preventDefault();

  if (!selectedVenue) {
    alert("Please select a stadium.");
    return;
  }

  if (selectedSeats.length === 0) {
    alert("Please select at least one seat.");
    return;
  }

  const name = document.getElementById("customerName").value.trim();
  const email = document.getElementById("customerEmail").value.trim();
  const phone = document.getElementById("customerPhone").value.trim();
  const date = document.getElementById("bookingDate").value;
  const slot = document.getElementById("bookingSlot").value;
  const payment = document.getElementById("payment").value;

  if (!name || !email || !phone || !date || !slot || !payment) {
    alert("Please fill all booking details.");
    return;
  }

  if (!/^[0-9]{10}$/.test(phone)) {
    alert("Enter a valid 10-digit phone number.");
    return;
  }

  const bookedSeats = getBookedSeats();

  if (selectedSeats.some(seat => bookedSeats.includes(seat))) {
    alert("Some seats are already booked. Please select again.");
    renderSeats();
    return;
  }

  const seatTotal = getSeatTotal();
  const snackTotal = getSnackTotal();

  const booking = {
    id: "SLN" + Date.now(),
    venueId: selectedVenue.id,
    stadium: selectedVenue.name,
    state: selectedVenue.state,
    city: selectedVenue.city,
    sport: selectedVenue.sport,
    name,
    email,
    phone,
    date,
    slot,
    seats: [...selectedSeats],
    snacks: JSON.parse(JSON.stringify(selectedSnacks)),
    payment,
    seatTotal,
    snackTotal,
    total: seatTotal + snackTotal,
    refundAmount: Math.round((seatTotal + snackTotal) * 0.5),
    refundStatus: "None",
    status: "Confirmed",
    createdAt: new Date().toISOString()
  };

  const bookings = getBookings();
  bookings.push(booking);
  saveBookings(bookings);

  currentBooking = booking;

  document.getElementById("bookingModal").style.display = "none";

  showTicket(booking);

  document.getElementById("confirmationModal").style.display = "flex";

  renderVenues();
});

// ==========================================
// TICKET AND QR CODE
// ==========================================

function showTicket(booking) {
  const ticket = document.getElementById("ticketArea");

  ticket.innerHTML = `
    <div class="ticket">
      <h2>🎟 SLN SPORTSBOOK</h2>
      <h3>Booking Confirmation</h3>

      <p><strong>Ticket ID:</strong> ${booking.id}</p>
      <p><strong>Customer:</strong> ${booking.name}</p>
      <p><strong>Stadium:</strong> ${booking.stadium}</p>
      <p><strong>Location:</strong> ${booking.city}, ${booking.state}</p>
      <p><strong>Sport:</strong> ${booking.sport}</p>
      <p><strong>Date:</strong> ${booking.date}</p>
      <p><strong>Time:</strong> ${booking.slot}</p>
      <p><strong>Seats:</strong> ${booking.seats.join(", ")}</p>
      <p><strong>Payment:</strong> ${booking.payment}</p>
      <h3>Total: ₹${booking.total}</h3>
      <p>Status: ${booking.status}</p>
    </div>
  `;

  const qr = document.getElementById("qrCode");
  qr.innerHTML = "";

  if (typeof QRCode !== "undefined") {
    new QRCode(qr, {
      text: JSON.stringify({
        ticket: booking.id,
        stadium: booking.stadium,
        date: booking.date,
        slot: booking.slot,
        seats: booking.seats
      }),
      width: 180,
      height: 180
    });
  } else {
    qr.textContent = "QR library unavailable. Ticket ID: " + booking.id;
  }
}

// ==========================================
// CUSTOMER BOOKING HISTORY
// ==========================================

function renderBookings() {
  const bookings = getBookings();

  document.getElementById("totalBookings").textContent =
    bookings.length;

  const list = document.getElementById("bookingList");

  list.innerHTML = "";

  if (!bookings.length) {
    list.innerHTML = "<p>No bookings found.</p>";
    return;
  }

  [...bookings].reverse().forEach(booking => {
    const card = document.createElement("div");
    card.className = "booking-card";

    card.innerHTML = `
      <h3>${booking.stadium}</h3>
      <p>Ticket: ${booking.id}</p>
      <p>Customer: ${booking.name}</p>
      <p>Date: ${booking.date}</p>
      <p>Time: ${booking.slot}</p>
      <p>Seats: ${booking.seats.join(", ")}</p>
      <p>Total: ₹${booking.total}</p>
      <p>Booking Status: ${booking.status}</p>
      <p>Refund Status: ${booking.refundStatus}</p>

      <button type="button" class="refund-btn"
        ${booking.refundStatus !== "None" || booking.status === "Cancelled" ? "disabled" : ""}>
        Request 50% Refund
      </button>
    `;

    card.querySelector(".refund-btn").addEventListener("click", () => {
      requestRefund(booking.id);
    });

    list.appendChild(card);
  });
}

// ==========================================
// REFUND REQUEST - 50%
// ==========================================

function requestRefund(bookingId) {
  const bookings = getBookings();

  const booking = bookings.find(b => b.id === bookingId);

  if (!booking) return;

  if (booking.refundStatus !== "None") {
    alert("Refund request already submitted.");
    return;
  }

  const confirmed = confirm(
    "Your refund request will be for 50% of ₹" +
    booking.total +
    " = ₹" + booking.refundAmount +
    ". Submit request?"
  );

  if (!confirmed) return;

  booking.refundStatus = "Pending Admin Approval";

  saveBookings(bookings);

  alert("Refund request submitted successfully.");

  renderBookings();
}

// ==========================================
// ADMIN LOGIN
// ==========================================

function openAdmin() {
  const password = prompt("Enter Admin Password:");

  if (password !== ADMIN_PASSWORD) {
    alert("Incorrect admin password.");
    showPage("home");
    return;
  }

  renderAdmin();
}

// ==========================================
// ADMIN DASHBOARD
// ==========================================

function renderAdmin() {
  const bookings = getBookings();

  const pending = bookings.filter(
    b => b.refundStatus === "Pending Admin Approval"
  );

  const approved = bookings.filter(
    b => b.refundStatus === "Approved"
  );

  document.getElementById("pendingRefundCount").textContent =
    pending.length;

  document.getElementById("approvedRefundCount").textContent =
    approved.length;

  document.getElementById("totalRefundAmount").textContent =
    "₹" + approved.reduce((sum, b) => sum + b.refundAmount, 0);

  // All bookings
  const adminList = document.getElementById("adminList");

  adminList.innerHTML = "";

  bookings.forEach(booking => {
    const item = document.createElement("div");
    item.className = "booking-card";

    item.innerHTML = `
      <h3>${booking.stadium}</h3>
      <p>Booking ID: ${booking.id}</p>
      <p>Customer: ${booking.name}</p>
      <p>Phone: ${booking.phone}</p>
      <p>Date: ${booking.date}</p>
      <p>Amount: ₹${booking.total}</p>
      <p>Status: ${booking.status}</p>
    `;

    adminList.appendChild(item);
  });

  // Refund table
  const table = document.getElementById("refundTable");

  table.innerHTML = "";

  bookings.filter(b => b.refundStatus !== "None").forEach(booking => {
    const row = document.createElement("tr");

    row.innerHTML = `
      <td>${booking.id}</td>
      <td>${booking.name}</td>
      <td>${booking.stadium}</td>
      <td>₹${booking.total}</td>
      <td>₹${booking.refundAmount}</td>
      <td>${booking.refundStatus}</td>
      <td></td>
    `;

    const actionCell = row.lastElementChild;

    if (booking.refundStatus === "Pending Admin Approval") {
      const approveButton = document.createElement("button");
      approveButton.textContent = "Approve";
      approveButton.type = "button";

      approveButton.addEventListener("click", () => {
        approveRefund(booking.id);
      });

      actionCell.appendChild(approveButton);

    } else {
      actionCell.textContent = "No action";
    }

    table.appendChild(row);
  });
}

// ==========================================
// ADMIN APPROVES REFUND
// ==========================================

function approveRefund(bookingId) {
  const bookings = getBookings();

  const booking = bookings.find(b => b.id === bookingId);

  if (!booking) return;

  if (booking.refundStatus !== "Pending Admin Approval") {
    alert("This refund is not pending.");
    return;
  }

  const confirmed = confirm(
    "Approve 50% refund of ₹" + booking.refundAmount + "?"
  );

  if (!confirmed) return;

  booking.refundStatus = "Approved";

  saveBookings(bookings);

  alert(
    "Refund approved. Amount: ₹" +
    booking.refundAmount +
    ". Please process the actual payment separately."
  );

  renderAdmin();
}

// ==========================================
// SIMPLE 3D STADIUM VIEW
// ==========================================

let stadiumScene = null;
let stadiumRenderer = null;
let stadiumAnimation = null;

function createStadium3D() {
  const container = document.getElementById("stadium360");

  if (!container || typeof THREE === "undefined") {
    if (container) {
      container.textContent = "3D preview unavailable.";
    }
    return;
  }

  if (stadiumAnimation) {
    cancelAnimationFrame(stadiumAnimation);
    stadiumAnimation = null;
  }

  if (stadiumRenderer) {
    stadiumRenderer.dispose();
    stadiumRenderer = null;
  }

  container.innerHTML = "";

  const width = Math.max(container.clientWidth, 280);
  const height = 260;

  stadiumScene = new THREE.Scene();
  stadiumScene.background = new THREE.Color(0x17251d);

  const camera = new THREE.PerspectiveCamera(
    45,
    width / height,
    0.1,
    1000
  );

  camera.position.set(12, 13, 16);

  stadiumRenderer = new THREE.WebGLRenderer({ antialias: true });

  stadiumRenderer.setSize(width, height);
  stadiumRenderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

  container.appendChild(stadiumRenderer.domElement);

  const light = new THREE.HemisphereLight(0xffffff, 0x334433, 2);
  stadiumScene.add(light);

  const groundGeometry = new THREE.PlaneGeometry(12, 8);
  const groundMaterial = new THREE.MeshStandardMaterial({
    color: 0x24843d
  });

  const ground = new THREE.Mesh(groundGeometry, groundMaterial);
  ground.rotation.x = -Math.PI / 2;
  stadiumScene.add(ground);

  const lineMaterial = new THREE.MeshBasicMaterial({
    color: 0xffffff
  });

  function makeLine(x, z, w, h) {
    const line = new THREE.Mesh(
      new THREE.BoxGeometry(w, 0.02, h),
      lineMaterial
    );

    line.position.set(x, 0.03, z);
    stadiumScene.add(line);
  }

  makeLine(0, -4, 12, 0.05);
  makeLine(0, 4, 12, 0.05);
  makeLine(-6, 0, 0.05, 8);
  makeLine(6, 0, 0.05, 8);
  makeLine(0, 0, 0.05, 8);
  makeLine(0, 0, 6, 0.05);

  const standMaterial = new THREE.MeshStandardMaterial({
    color: 0x777777
  });

  [
    [0, -5.3, 13, 1],
    [0, 5.3, 13, 1],
    [-7.3, 0, 1, 10],
    [7.3, 0, 1, 10]
  ].forEach(([x, z, w, h]) => {
    const stand = new THREE.Mesh(
      new THREE.BoxGeometry(w, 1.3, h),
      standMaterial
    );

    stand.position.set(x, 0.6, z);
    stadiumScene.add(stand);
  });

  if (THREE.OrbitControls) {
    const controls = new THREE.OrbitControls(camera, stadiumRenderer.domElement);
    controls.enableDamping = true;
    controls.maxPolarAngle = Math.PI / 2.05;

    function animate() {
      stadiumAnimation = requestAnimationFrame(animate);
      controls.update();
      stadiumRenderer.render(stadiumScene, camera);
    }

    animate();

  } else {
    stadiumRenderer.render(stadiumScene, camera);
  }
}

// ==========================================
// EVENT LISTENERS
// ==========================================

document.getElementById("searchFilter").addEventListener("input", renderVenues);

document.getElementById("stateFilter").addEventListener("change", updateCities);

document.getElementById("cityFilter").addEventListener("change", renderVenues);

document.getElementById("sportFilter").addEventListener("change", renderVenues);

document.getElementById("bookingDate").addEventListener("change", () => {
  selectedSeats = [];
  renderSeats();
  updateTotal();
});

document.getElementById("bookingSlot").addEventListener("change", () => {
  selectedSeats = [];
  renderSeats();
  updateTotal();
});

// ==========================================
// START APPLICATION
// ==========================================

function initializeApp() {
  loadStates();
  updateCities();
  renderVenues();
}

initializeApp();
