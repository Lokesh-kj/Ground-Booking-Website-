
"use strict";

document.addEventListener("DOMContentLoaded", () => {

    // FACILITY SEARCH
    const searchInput = document.getElementById("facilitySearch");
    const cards = document.querySelectorAll(".facility-card");
    const noResults = document.getElementById("noResults");

    if (searchInput) {
        searchInput.addEventListener("input", () => {
            const query = searchInput.value.toLowerCase().trim();
            let visible = 0;

            cards.forEach(card => {
                const text = (
                    card.dataset.search || card.textContent
                ).toLowerCase();

                const match = text.includes(query);
                card.classList.toggle("hidden", !match);

                if (match) visible++;
            });

            if (noResults) {
                noResults.classList.toggle("hidden", visible > 0);
            }
        });
    }

    // NEARBY SPORTS FACILITIES
    const nearbyButton = document.getElementById("nearbySearch");

    if (nearbyButton) {
        nearbyButton.addEventListener("click", () => {

            if (!navigator.geolocation) {
                alert("Location is not supported by your browser.");
                return;
            }

            const oldText = nearbyButton.textContent;
            nearbyButton.disabled = true;
            nearbyButton.textContent = "Finding location...";

            navigator.geolocation.getCurrentPosition(
                position => {
                    const lat = position.coords.latitude;
                    const lng = position.coords.longitude;

                    const url =
                        `https://www.google.com/maps/search/sports+grounds/@${lat},${lng},14z`;

                    window.open(url, "_blank", "noopener,noreferrer");

                    nearbyButton.disabled = false;
                    nearbyButton.textContent = oldText;
                },
                () => {
                    alert("Please allow location permission.");
                    nearbyButton.disabled = false;
                    nearbyButton.textContent = oldText;
                }
            );
        });
    }

    // BOOKING SLOT AVAILABILITY
    const bookingForm = document.getElementById("bookingForm");
    const bookingDate = document.getElementById("bookingDate");

    if (bookingForm && bookingDate) {

        const slots = bookingForm.querySelectorAll(".slot");
        const groundId = bookingForm.dataset.ground;

        let unavailable = [];

        try {
            unavailable = JSON.parse(
                bookingForm.dataset.unavailable || "[]"
            );
        } catch {
            unavailable = [];
        }

        async function checkAvailability() {

            const date = bookingDate.value;

            if (!date || !groundId) return;

            try {
                const url =
                    `/api/availability?ground_id=${encodeURIComponent(groundId)}&date=${encodeURIComponent(date)}`;

                const response = await fetch(url);
                const data = await response.json();

                if (!response.ok) {
                    throw new Error(data.error || "Availability check failed");
                }

                const booked = new Set(data.booked || []);

                slots.forEach(label => {
                    const input = label.querySelector(
                        'input[name="slot"]'
                    );

                    if (!input) return;

                    const alreadyUnavailable =
                        unavailable.includes(`${date}|${input.value}`);

                    const isBooked = booked.has(input.value);

                    const disabled = alreadyUnavailable || isBooked;

                    input.disabled = disabled;

                    if (disabled) {
                        input.checked = false;
                    }

                    label.classList.toggle("disabled", disabled);
                });

            } catch (error) {
                console.error("Availability error:", error);
            }
        }

        bookingDate.addEventListener("change", checkAvailability);

        if (bookingDate.value) {
            checkAvailability();
        }

        // Prevent invalid booking submissions
        bookingForm.addEventListener("submit", event => {

            const selected = bookingForm.querySelector(
                'input[name="slot"]:checked:not(:disabled)'
            );

            if (!bookingDate.value || !selected) {
                event.preventDefault();
                alert("Select a date and available time slot.");
            }
        });
    }

});
