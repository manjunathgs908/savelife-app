# Pay Online from real booking history

Replaces the sample bookings and hardcoded sample fares in TripsScreen with authenticated, paginated server history. Displays only server-provided dates and bill amounts. Pay Online opens a validated HTTPS Razorpay link using existing React Native Linking; no new dependencies.

Requires the paired medifleet-backend payment-links branch first:
- GET /api/trips/customer-history?page=1
- POST /api/trips/:id/payment/link
Both require the existing userToken Bearer JWT. The backend enables online payment only with PAYMENT_LINKS_ENABLED=true and owns payment eligibility/amounts.

The screen refreshes on focus, app return and pull-to-refresh. Browser return does not imply payment success. Loading/error/empty states are separate, stale requests cannot replace newer results, and payment taps are guarded against duplication. Server-provided canPayOnline gates the button; the server rechecks ownership and balance on every click.

Run API tests: `node --test tests/paymentApi.test.cjs` (6 tests). JSX was parsed successfully with Babel. No physical device checkout or Expo release has been performed. Validate on Android/iOS: login, history pagination, network failure/retry, checkout cancellation, successful test payment, return and refresh, and background/foreground transitions. Confirm runtime compatibility before any OTA update.

The generated link can be used by web/WhatsApp too; this change does not implement or send WhatsApp messages.
