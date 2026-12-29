
const states = [
  "Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar",
  "Chhattisgarh", "Goa", "Gujarat", "Haryana",
  "Himachal Pradesh", "Jharkhand", "Karnataka", "Kerala",
  "Madhya Pradesh", "Maharashtra", "Manipur", "Meghalaya",
  "Mizoram", "Nagaland", "Odisha", "Punjab",
  "Rajasthan", "Sikkim", "Tamil Nadu", "Telangana",
  "Tripura", "Uttar Pradesh", "Uttarakhand", "West Bengal",
  "Andaman and Nicobar Islands", "Chandigarh",
  "Dadra and Nagar Haveli and Daman and Diu",
  "Delhi", "Jammu and Kashmir", "Ladakh",
  "Lakshadweep", "Puducherry"
];

const venues = [
  {id:1,name:"M. Chinnaswamy Stadium",city:"Bengaluru",state:"Karnataka",sport:"Cricket",price:200},
  {id:2,name:"Kanteerava Stadium",city:"Bengaluru",state:"Karnataka",sport:"Football",price:250},
  {id:3,name:"Sree Kanteerava Indoor Stadium",city:"Bengaluru",state:"Karnataka",sport:"Basketball",price:200},
  {id:4,name:"Jawaharlal Nehru Stadium",city:"Kochi",state:"Kerala",sport:"Football",price:250},
  {id:5,name:"Wankhede Stadium",city:"Mumbai",state:"Maharashtra",sport:"Cricket",price:300},
  {id:6,name:"Eden Gardens",city:"Kolkata",state:"West Bengal",sport:"Cricket",price:300},
  {id:7,name:"Narendra Modi Stadium",city:"Ahmedabad",state:"Gujarat",sport:"Cricket",price:350},
  {id:8,name:"Arun Jaitley Stadium",city:"Delhi",state:"Delhi",sport:"Cricket",price:300},
  {id:9,name:"M. A. Chidambaram Stadium",city:"Chennai",state:"Tamil Nadu",sport:"Cricket",price:300},
  {id:10,name:"Rajiv Gandhi Stadium",city:"Hyderabad",state:"Telangana",sport:"Cricket",price:250},
  {id:11,name:"Sawai Mansingh Stadium",city:"Jaipur",state:"Rajasthan",sport:"Cricket",price:250},
  {id:12,name:"Indira Gandhi Athletic Stadium",city:"Guwahati",state:"Assam",sport:"Football",price:200}
];

const snacks = [
  {id:"popcorn",name:"Popcorn",price:80,emoji:"🍿"},
  {id:"burger",name:"Burger",price:120,emoji:"🍔"},
  {id:"sandwich",name:"Sandwich",price:100,emoji:"🥪"},
  {id:"pizza",name:"Pizza",price:180,emoji:"🍕"},
  {id:"chips",name:"Chips",price:40,emoji:"🍟"},
  {id:"water",name:"Water Bottle",price:20,emoji:"💧"},
  {id:"juice",name:"Fruit Juice",price:60,emoji:"🧃"},
  {id:"coffee",name:"Coffee",price:50,emoji:"☕"}
];

const seatCategories = {
  GENERAL: {price:200,rows:["A","B","C","D"]},
  PREMIUM: {price:350,rows:["E","F","G"]},
  VIP: {price:500,rows:["H","I"]}
};

let selectedVenue = null;
let selectedSeats = [];
let selectedSection = "GENERAL";
let snackQuantities = {};
let currentBooking = null;

const ADMIN_PASSWORD = "loki1030";
let adminUnlocked = false;

let scene, camera, renderer, controls, stadiumAnimation;
let stadiumInitialized = false;

// ---------------- STORAGE ----------------

function getBookings() {
  try {
    return JSON.parse(localStorage.getItem("sportsBookings") || "[]");
  } catch (error) {
    console.error("Could not read bookings:", error);
    return [];
  }
}

function saveBookings(bookings) {
  localStorage.setItem("sportsBookings", JSON.stringify(bookings));
}

function money(amount) {
  return "₹" + Number(amount || 0).toFixed(2);
}

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&":"&amp;",
    "<":"&lt;",
    ">":"&gt;",
    '"':"&quot;",
    "'":"&#39;"
  })[char]);
}

// ---------------- STATE AND CITY FILTERS ----------------

function populateStates() {
  const select = document.getElementById("stateFilter");
  if (!select) return;

  select.innerHTML = '<option value="">All States</option>';

  states.forEach(state => {
    const option = document.createElement("option");
    option.value = state;
    option.textContent = state;
    select.appendChild(option);
  });
}

function updateCities() {
  const state = document.getElementById("stateFilter").value;

  const cities = [...new Set(
    venues
      .filter(v => !state || v.state === state)
      .map(v => v.city)
  )];

  const citySelect = document.getElementById("cityFilter");

  citySelect.innerHTML = '<option value="">All Cities</option>';

  cities.forEach(city => {
    const option = document.createElement("option");
    option.value = city;
    option.textContent = city;
    citySelect.appendChild(option);
  });

  renderVenues();
}

function renderVenues() {
  const search = document.getElementById("searchFilter").value.toLowerCase();
  const state = document.getElementById("stateFilter").value;
  const city = document.getElementById("cityFilter").value;
  const sport = document.getElementById("sportFilter").value;

  const filtered = venues.filter(v =>
    (!state || v.state === state) &&
    (!city || v.city === city) &&
    (!sport || v.sport === sport) &&
    v.name.toLowerCase().includes(search)
  );

  document.getElementById("venueCount").textContent =
    `${filtered.length} stadiums found`;

  document.getElementById("venueGrid").innerHTML =
    filtered.map(v => `
      <article class="venue-card">
        <div class="venue-icon">🏟️</div>
        <h3>${escapeHTML(v.name)}</h3>
        <p>📍 ${escapeHTML(v.city)}, ${escapeHTML(v.state)}</p>
        <p>🏆 ${escapeHTML(v.sport)}</p>
        <p>Starting from ${money(v.price)}</p>
        <button class="primary" onclick="openBooking(${v.id})">
          Book Now
        </button>
      </article>
    `).join("") || "<p>No stadiums found.</p>";
}

// ---------------- BOOKING MODAL ----------------

function openBooking(id) {
  selectedVenue = venues.find(v => v.id === id);

  if (!selectedVenue) {
    alert("Stadium not found.");
    return;
  }

  selectedSeats = [];
  snackQuantities = {};
  selectedSection = "GENERAL";

  document.getElementById("modalVenueName").textContent =
    selectedVenue.name;

  document.getElementById("bookingForm").reset();

  const dateInput = document.getElementById("bookingDate");
  dateInput.min = new Date().toISOString().split("T")[0];

  renderSeats();
  renderSnackMenu();
  updateSummary();

  document.getElementById("bookingModal").classList.add("show");

  setTimeout(initStadium360, 100);
}

function closeModal() {
  document.getElementById("bookingModal").classList.remove("show");
}

function closeConfirmation() {
  document.getElementById("confirmationModal").classList.remove("show");
}

// ---------------- SEAT BOOKING ----------------

function getSeatNames() {
  return seatCategories[selectedSection].rows.flatMap(row =>
    Array.from({length:8}, (_,i) =>
      `${selectedSection}-${row}${i+1}`
    )
  );
}

function getSeatPrice(seat) {
  return seatCategories[seat.split("-")[0]].price;
}

function getBookedSeats() {
  const bookings = getBookings();

  const date = document.getElementById("bookingDate").value;
  const slot = document.getElementById("bookingSlot").value;

  if (!date || !slot || !selectedVenue) return [];

  return bookings
    .filter(b =>
      b.venueId === selectedVenue.id &&
      b.date === date &&
      b.slot === slot
    )
    .flatMap(b => b.seats || []);
}

function changeSeatSection(section) {
  if (!seatCategories[section]) return;

  selectedSection = section;
  renderSeats();
}

function renderSeats() {
  const booked = getBookedSeats();

  document.getElementById("seatCategoryInfo").textContent =
    `${selectedSection} section - ${money(seatCategories[selectedSection].price)} per seat`;

  document.getElementById("seatGrid").innerHTML =
    getSeatNames().map(seat => {
      const isBooked = booked.includes(seat);
      const isSelected = selectedSeats.includes(seat);

      return `
        <button type="button"
          class="seat ${isBooked ? "booked" : isSelected ? "selected" : ""}"
          ${isBooked ? "disabled" : ""}
          onclick="toggleSeat('${seat}')">
          ${seat.split("-")[1]}
        </button>
      `;
    }).join("");

  updateSeatDisplay();
}

function toggleSeat(seat) {
  if (selectedSeats.includes(seat)) {
    selectedSeats = selectedSeats.filter(s => s !== seat);
  } else {
    if (selectedSeats.length >= 10) {
      alert("Maximum 10 seats per booking.");
      return;
    }

    selectedSeats.push(seat);
  }

  renderSeats();
  updateSummary();
}

function updateSeatDisplay() {
  document.getElementById("selectedSeats").textContent =
    selectedSeats.length
      ? "Selected: " + selectedSeats.join(", ")
      : "No seats selected";
}

// ---------------- SNACK ORDERING ----------------

function renderSnackMenu() {
  document.getElementById("snackMenu").innerHTML =
    snacks.map(s => `
      <div class="snack-item">
        <strong>${s.emoji} ${escapeHTML(s.name)}</strong>
        <p>${money(s.price)}</p>

        <input type="number"
          min="0"
          max="20"
          value="${snackQuantities[s.id] || 0}"
          aria-label="${escapeHTML(s.name)} quantity"
          onchange="setSnackQuantity('${s.id}',this.value)">
      </div>
    `).join("");
}

function setSnackQuantity(id, value) {
  const quantity = Math.max(
    0,
    Math.min(20, Math.floor(Number(value) || 0))
  );

  snackQuantities[id] = quantity;
  updateSummary();
}

function getSelectedSnacks() {
  return snacks
    .filter(s => snackQuantities[s.id] > 0)
    .map(s => ({
      id:s.id,
      name:s.name,
      price:s.price,
      quantity:snackQuantities[s.id]
    }));
}

// ---------------- PRICE SUMMARY ----------------

function updateSummary() {
  const seatTotal = selectedSeats.reduce(
    (sum, seat) => sum + getSeatPrice(seat), 0
  );

  const snackTotal = getSelectedSnacks().reduce(
    (sum, snack) => sum + snack.price * snack.quantity, 0
  );

  document.getElementById("seatTotal").textContent = money(seatTotal);
  document.getElementById("snackTotal").textContent = money(snackTotal);
  document.getElementById("grandTotal").textContent =
    money(seatTotal + snackTotal);
}

// ---------------- COMPLETE BOOKING ----------------

document.getElementById("bookingDate").addEventListener("change", renderSeats);
document.getElementById("bookingSlot").addEventListener("change", renderSeats);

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

  const date = document.getElementById("bookingDate").value;
  const slot = document.getElementById("bookingSlot").value;
  const today = new Date().toISOString().split("T")[0];

  if (!date || date < today || !slot) {
    alert("Please select a valid booking date and time.");
    return;
  }

  const bookings = getBookings();

  const booked = bookings
    .filter(b =>
      b.venueId === selectedVenue.id &&
      b.date === date &&
      b.slot === slot
    )
    .flatMap(b => b.seats || []);

  if (selectedSeats.some(seat => booked.includes(seat))) {
    alert("One or more seats have already been booked. Please select again.");
    renderSeats();
    return;
  }

  const seatTotal = selectedSeats.reduce(
    (sum, seat) => sum + getSeatPrice(seat), 0
  );

  const snacksOrdered = getSelectedSnacks();

  const snackTotal = snacksOrdered.reduce(
    (sum, s) => sum + s.price * s.quantity, 0
  );

  const booking = {
    id:"SB" + Date.now(),
    venueId:selectedVenue.id,
    venue:selectedVenue.name,
    city:selectedVenue.city,
    state:selectedVenue.state,
    customer:document.getElementById("customerName").value.trim(),
    email:document.getElementById("customerEmail").value.trim(),
    phone:document.getElementById("customerPhone").value.trim(),
    date,
    slot,
    seats:[...selectedSeats],
    snacks:snacksOrdered,
    total:seatTotal + snackTotal,
    payment:document.getElementById("payment").value,
    createdAt:new Date().toISOString(),
    refundStatus:null,
    refundAmount:0
  };

  if (!booking.customer || !booking.email || !booking.phone) {
    alert("Please fill all customer details.");
    return;
  }

  bookings.push(booking);
  saveBookings(bookings);

  currentBooking = booking;

  closeModal();
  generateTicket(booking);

  document.getElementById("confirmationModal").classList.add("show");

  renderBookings();
});

// ---------------- QR TICKET ----------------

function generateTicket(booking) {
  document.getElementById("ticketArea").innerHTML = `
    <div class="booking-card">
      <h3>🏟️ SportsBook Ticket</h3>
      <p><b>Booking ID:</b> ${escapeHTML(booking.id)}</p>
      <p><b>Name:</b> ${escapeHTML(booking.customer)}</p>
      <p><b>Stadium:</b> ${escapeHTML(booking.venue)}</p>
      <p><b>Location:</b> ${escapeHTML(booking.city)}</p>
      <p><b>Date:</b> ${escapeHTML(booking.date)}</p>
      <p><b>Time:</b> ${escapeHTML(booking.slot)}</p>
      <p><b>Seats:</b> ${escapeHTML((booking.seats || []).join(", "))}</p>
      <p><b>Snacks:</b> ${escapeHTML(
        (booking.snacks || []).map(s =>
          `${s.name} x ${s.quantity}`
        ).join(", ") || "None"
      )}</p>
      <h3>Total: ${money(booking.total)}</h3>
      <p>Payment: ${escapeHTML(booking.payment)}</p>
      <p>Demo ticket - not an official stadium admission pass.</p>
    </div>
  `;

  const qr = document.getElementById("qrCode");
  qr.innerHTML = "";

  if (window.QRCode) {
    new QRCode(qr, {
      text:JSON.stringify({
        bookingId:booking.id,
        venue:booking.venue,
        date:booking.date,
        seats:booking.seats
      }),
      width:150,
      height:150
    });
  } else {
    qr.textContent = "QR library could not load.";
  }
}

function printTicket() {
  const content = document.getElementById("ticketArea").innerHTML;
  const qr = document.getElementById("qrCode").innerHTML;
  const win = window.open("", "_blank");

  if (!win) {
    alert("Allow pop-ups to print your ticket.");
    return;
  }

  win.document.write(`
    <html>
      <head>
        <title>SportsBook Ticket</title>
        <style>
          body{font-family:Arial;padding:30px}
          .booking-card{border:1px solid #ccc;padding:20px;border-radius:12px}
        </style>
      </head>
      <body>${content}${qr}</body>
    </html>
  `);

  win.document.close();
  win.focus();
  win.print();
}

// ---------------- CUSTOMER BOOKING HISTORY ----------------

function renderBookings() {
  const bookings = getBookings();

  document.getElementById("bookingList").innerHTML =
    bookings.length ? bookings.map(b => `
      <div class="booking-card">
        <h3>${escapeHTML(b.venue)}</h3>
        <p>Booking ID: ${escapeHTML(b.id)}</p>
        <p>${escapeHTML(b.date)} | ${escapeHTML(b.slot)}</p>
        <p>Seats: ${escapeHTML((b.seats || []).join(", "))}</p>
        <h3>${money(b.total)}</h3>

        <p><b>Refund Status:</b>
          ${escapeHTML(b.refundStatus || "Not Requested")}
        </p>

        ${b.refundStatus ? `
          <p><b>Refund Amount:</b> ${money(b.refundAmount)}</p>
        ` : ""}

        <button onclick="reprintTicket('${escapeHTML(b.id)}')">
          View Ticket
        </button>

        <button
          onclick="requestRefund('${escapeHTML(b.id)}')"
          ${b.refundStatus ? "disabled" : ""}>
          Request 50% Refund
        </button>
      </div>
    `).join("") : "<p>No bookings yet.</p>";

  document.getElementById("totalBookings").textContent =
    bookings.length;

  document.getElementById("adminList").innerHTML =
    bookings.map(b => `
      <div class="booking-card">
        <b>${escapeHTML(b.id)}</b> -
        ${escapeHTML(b.customer)}
        <p>
          ${escapeHTML(b.venue)} |
          ${escapeHTML(b.date)} |
          ${money(b.total)}
        </p>
        <p>Refund: ${escapeHTML(b.refundStatus || "Not Requested")}</p>
      </div>
    `).join("") || "<p>No bookings available.</p>";

  if (document.getElementById("refundTable")) {
    renderRefundRequests();
  }
}

function reprintTicket(id) {
  const booking = getBookings().find(b => b.id === id);

  if (!booking) {
    alert("Booking not found.");
    return;
  }

  currentBooking = booking;
  generateTicket(booking);

  document.getElementById("confirmationModal").classList.add("show");
}

// ---------------- CUSTOMER REFUND REQUEST ----------------

function requestRefund(id) {
  const bookings = getBookings();
  const booking = bookings.find(b => b.id === id);

  if (!booking) {
    alert("Booking not found.");
    return;
  }

  if (booking.refundStatus) {
    alert("Refund request has already been submitted.");
    return;
  }

  const refundAmount = Number(booking.total) * 0.50;

  const confirmed = confirm(
    "REQUEST 50% REFUND\n\n" +
    "Booking ID: " + booking.id + "\n" +
    "Customer: " + booking.customer + "\n" +
    "Original Amount: " + money(booking.total) + "\n" +
    "Refund Amount: " + money(refundAmount) + "\n\n" +
    "Submit refund request?"
  );

  if (!confirmed) return;

  booking.refundAmount = refundAmount;
  booking.refundStatus = "Pending Admin Approval";
  booking.refundRequestedAt = new Date().toLocaleString();

  saveBookings(bookings);

  alert(
    "Refund request submitted successfully!\n\n" +
    "Refund Amount: " + money(refundAmount) + "\n" +
    "Status: Pending Admin Approval"
  );

  renderBookings();
}

// ---------------- ADMIN REFUND MANAGEMENT ----------------

function renderRefundRequests() {
  const bookings = getBookings();

  const requests = bookings.filter(b =>
    b.refundStatus === "Pending Admin Approval" ||
    b.refundStatus === "Approved"
  );

  const pending = requests.filter(
    b => b.refundStatus === "Pending Admin Approval"
  );

  const approved = requests.filter(
    b => b.refundStatus === "Approved"
  );

  const totalApproved = approved.reduce(
    (sum,b) => sum + Number(b.refundAmount || 0), 0
  );

  const pendingElement = document.getElementById("pendingRefundCount");
  const approvedElement = document.getElementById("approvedRefundCount");
  const totalElement = document.getElementById("totalRefundAmount");

  if (pendingElement) pendingElement.textContent = pending.length;
  if (approvedElement) approvedElement.textContent = approved.length;
  if (totalElement) totalElement.textContent = money(totalApproved);

  const table = document.getElementById("refundTable");
  if (!table) return;

  table.innerHTML = requests.length
    ? requests.map(b => `
      <tr>
        <td>${escapeHTML(b.id)}</td>
        <td>${escapeHTML(b.customer)}</td>
        <td>${escapeHTML(b.phone)}</td>
        <td>${escapeHTML(b.venue)}</td>
        <td>${money(b.total)}</td>
        <td>${money(b.refundAmount)}</td>
        <td>${escapeHTML(b.refundRequestedAt || "-")}</td>
        <td>${escapeHTML(b.refundStatus)}</td>
        <td>
          ${
            b.refundStatus === "Pending Admin Approval"
              ? `<button class="primary"
                  onclick="approveRefund('${escapeHTML(b.id)}')">
                  Approve Refund
                </button>`
              : `<span>✔ Approved</span>`
          }
        </td>
      </tr>
    `).join("")
    : `<tr><td colspan="9">No refund requests available.</td></tr>`;
}

function approveRefund(id) {
  if (!adminUnlocked) {
    alert("Admin login required.");
    return;
  }

  const bookings = getBookings();
  const booking = bookings.find(b => b.id === id);

  if (!booking) {
    alert("Booking not found.");
    return;
  }

  if (booking.refundStatus !== "Pending Admin Approval") {
    alert("This refund has already been processed.");
    return;
  }

  const refundAmount = Number(booking.total) * 0.50;

  if (!confirm(
    "APPROVE 50% REFUND?\n\n" +
    "Customer: " + booking.customer + "\n" +
    "Booking ID: " + booking.id + "\n" +
    "Original Amount: " + money(booking.total) + "\n" +
    "Refund Amount: " + money(refundAmount) + "\n\n" +
    "Confirm approval?"
  )) return;

  booking.refundAmount = refundAmount;
  booking.refundStatus = "Approved";
  booking.refundApprovedAt = new Date().toLocaleString();
  booking.refundApprovedBy = "SLN SportsBook Admin";

  saveBookings(bookings);

  alert(
    "REFUND APPROVED!\n\n" +
    "Customer: " + booking.customer + "\n" +
    "Refund: " + money(refundAmount) + "\n\n" +
    "Please transfer the amount to the customer's account."
  );

  renderBookings();
  renderRefundRequests();
}

// ---------------- DELETE BOOKINGS ----------------

function clearBookings() {
  if (!adminUnlocked) {
    const password = prompt("Enter Admin Password:");

    if (password !== ADMIN_PASSWORD) {
      alert("Incorrect password.");
      return;
    }

    adminUnlocked = true;
  }

  if (!confirm("Delete all demo bookings on this browser?")) return;

  saveBookings([]);
  renderBookings();
  renderVenues();
}

// ---------------- PAGE NAVIGATION ----------------

function showPage(page) {
  if (page === "admin" && !adminUnlocked) {
    const password = prompt("Enter SLN SportsBook Admin Password:");

    if (password !== ADMIN_PASSWORD) {
      alert("Incorrect Admin Password! Access denied.");
      return;
    }

    adminUnlocked = true;
    alert("Admin login successful!");
  }

  const target = document.getElementById(page);

  if (!target) {
    alert("Page not found: " + page);
    return;
  }

  document.querySelectorAll(".page").forEach(p =>
    p.classList.remove("active")
  );

  target.classList.add("active");

  if (page === "bookings" || page === "admin") {
    renderBookings();
  }

  if (page === "admin") {
    renderRefundRequests();
  }

  window.scrollTo(0,0);
}

// ---------------- 3D STADIUM VIEW ----------------

function initStadium360() {
  const container = document.getElementById("stadium360");

  if (!container || !window.THREE) return;

  if (!window.THREE.OrbitControls) {
    container.textContent =
      "3D controls library could not load. Check your internet connection.";
    return;
  }

  if (renderer) {
    if (renderer.domElement.parentNode !== container) {
      container.appendChild(renderer.domElement);
    }

    resizeStadium360();
    return;
  }

  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x10251c);

  camera = new THREE.PerspectiveCamera(
    55,
    container.clientWidth / container.clientHeight,
    0.1,
    1000
  );

  camera.position.set(0,14,24);

  renderer = new THREE.WebGLRenderer({antialias:true});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio,2));
  renderer.setSize(container.clientWidth,container.clientHeight);

  container.appendChild(renderer.domElement);

  controls = new THREE.OrbitControls(camera,renderer.domElement);
  controls.enableDamping = true;
  controls.minDistance = 12;
  controls.maxDistance = 45;
  controls.maxPolarAngle = Math.PI / 2.05;

  scene.add(
    new THREE.HemisphereLight(0xffffff,0x263b2c,2)
  );

  const light = new THREE.DirectionalLight(0xffffff,2);
  light.position.set(10,20,10);
  scene.add(light);

  const field = new THREE.Mesh(
    new THREE.BoxGeometry(12,0.3,8),
    new THREE.MeshStandardMaterial({color:0x238348})
  );

  field.position.y = 0;
  scene.add(field);

  const lineMaterial = new THREE.MeshBasicMaterial({
    color:0xffffff
  });

  function line(x,z,w,d) {
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(w,0.04,d),
      lineMaterial
    );

    mesh.position.set(x,0.17,z);
    scene.add(mesh);
  }

  line(0,0,0.06,8);
  line(0,4,12,0.06);
  line(0,-4,12,0.06);
  line(6,0,0.06,8);
  line(-6,0,0.06,8);

  const ringMaterial = new THREE.MeshStandardMaterial({
    color:0x9cbf79,
    side:THREE.DoubleSide
  });

  for (let i=0;i<4;i++) {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(9+i*1.5,0.45,8,80),
      ringMaterial
    );

    ring.rotation.x = Math.PI/2;
    ring.position.y = 1+i*0.7;
    scene.add(ring);
  }

  const roof = new THREE.Mesh(
    new THREE.TorusGeometry(15,0.5,8,80),
    new THREE.MeshStandardMaterial({color:0x344c40})
  );

  roof.rotation.x = Math.PI/2;
  roof.position.y = 5;
  scene.add(roof);

  function animate() {
    stadiumAnimation = requestAnimationFrame(animate);
    controls.update();
    renderer.render(scene,camera);
  }

  animate();
  stadiumInitialized = true;
}

function resizeStadium360() {
  const container = document.getElementById("stadium360");

  if (!renderer || !camera || !container) return;

  const width = container.clientWidth;
  const height = container.clientHeight;

  if (!width || !height) return;

  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.setSize(width,height);
}

function reset360View() {
  if (!camera || !controls) return;

  camera.position.set(0,14,24);
  controls.target.set(0,0,0);
  controls.update();
}

function change360View(view) {
  if (!camera || !controls) return;

  if (view === "top") {
    camera.position.set(0,35,0.1);
  } else {
    camera.position.set(0,8,28);
  }

  controls.target.set(0,0,0);
  controls.update();
}

window.addEventListener("resize",resizeStadium360);

// ---------------- INITIALIZE APP ----------------

populateStates();
updateCities();
renderVenues();
renderBookings();
