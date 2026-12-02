# 001 — Fix Modal enter/exit (CreateBooking + calendar detail)

- **Status**: DONE (worktree `modal-enter-exit-f7e50bbf`; review **Approve**; pending `/apply-worktree`)
- **Commit**: `49cb2384`
- **Severity**: HIGH
- **Category**: Missed opportunities / Interruptibility / Easing & duration
- **Estimated scope**: 3–4 files (tokens + CreateBookingModal + BookingCalendar parent + detail modal); medium

## Problem

Admin modals either teleport open/closed, or declare an exit animation that never runs.

`client/src/components/Admin/CreateBookingModal.tsx:410–418` — early return unmounts before Framer can play `exit`. Backdrop has no fade:

```tsx
// CreateBookingModal.tsx:410–418 — current
if (!isOpen) return null;

return (
  <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
    <motion.div
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.95 }}
      className="bg-white rounded-2xl shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto"
    >
```

`client/src/components/Admin/BookingCalendar.tsx:1384–1396` — parent also unmounts the modal when closed, which would kill exit even after fixing the child:

```tsx
{/* 關閉時卸載，避免與 FullCalendar 連動重繪時子元件重複掛載／effect 洗版 */}
{showCreateModal && (
  <CreateBookingModal
    isOpen={showCreateModal}
    onClose={() => setShowCreateModal(false)}
    ...
  />
)}
```

`client/src/components/Admin/BookingCalendar.tsx:983–985` — booking detail modal has zero enter/exit:

```tsx
{showDetailModal && (
  <div className="fixed inset-0 bg-gray-600 bg-opacity-50 overflow-y-auto h-full w-full z-50">
    <div className="relative top-20 mx-auto p-5 border w-11/12 md:w-3/4 lg:w-1/2 shadow-lg rounded-md bg-white max-h-[90vh] overflow-y-auto">
```

Product personality: crisp dashboard / operate UI. Modal motion must stay short, ease-out, no bounce.

Repo already depends on `framer-motion` `^12.23.12` (`client/package.json`). Do **not** add packages.

## Target

Add shared motion tokens on `:root` in `client/src/styles/globals.css`:

```css
:root {
  /* …existing vars… */
  --ease-out: cubic-bezier(0.23, 1, 0.32, 1);
  --ease-in-out: cubic-bezier(0.77, 0, 0.175, 1);
  --ease-drawer: cubic-bezier(0.32, 0.72, 0, 1);
  --duration-press: 160ms;
  --duration-modal: 280ms;
}
```

**CreateBookingModal** end state:

- Always return an `AnimatePresence` tree (never `if (!isOpen) return null` before it).
- When `isOpen`, render:
  - Backdrop: `motion.div` `fixed inset-0 z-50 bg-black/50`, `initial={{ opacity: 0 }}` `animate={{ opacity: 1 }}` `exit={{ opacity: 0 }}`, `transition={{ duration: 0.28, ease: [0.23, 1, 0.32, 1] }}` (matches `--ease-out` / `--duration-modal`).
  - Panel: centered flex wrapper (non-animated layout) + `motion.div` panel with  
    `initial={{ opacity: 0, scale: 0.96 }}`  
    `animate={{ opacity: 1, scale: 1 }}`  
    `exit={{ opacity: 0, scale: 0.96 }}`  
    `transition={{ duration: 0.28, ease: [0.23, 1, 0.32, 1] }}`  
    `transform-origin: center` (modals are exempt from trigger-origin).
- **Never** `scale(0)`.
- `useReducedMotion()` from `framer-motion`: if true, animate **opacity only** (no scale), duration `0.15`.
- Backdrop click / Esc may call `onClose` as today; exit must finish before parent forgets the tree (see parent step).

**BookingCalendar CreateBooking parent** end state:

- Always mount `<CreateBookingModal isOpen={showCreateModal} … />` (remove `{showCreateModal && (` gate).
- Keeping the instance mounted with `isOpen={false}` satisfies the old “avoid remount spam” comment better than conditional mount: effects should already guard on `isOpen` inside the modal (verify `useEffect` deps use `isOpen`; do not fetch when closed).

**Booking detail modal** end state:

- Wrap with `AnimatePresence`.
- Backdrop + panel same opacity/scale recipe as above (`0.28s`, ease `[0.23, 1, 0.32, 1]`, scale `0.96`).
- Keep existing inner markup/classes; only wrap motion shells. Do not restyle the form.

## Repo conventions to follow

- Global design tokens live in `client/src/styles/globals.css` `:root` (same file as `--platform-primary`).
- Framer Motion exemplar already in this file (`motion.div` + `initial`/`animate`/`exit`) — extend it with `AnimatePresence` + `useReducedMotion`, matching patterns in `client/src/components/Layout/Navbar.tsx` (`AnimatePresence` around conditional UI).
- Tailwind utility classes for layout; motion values via Framer props (not `transition-all`).

## Steps

1. **`client/src/styles/globals.css`** — Inside existing `:root { … }` (after `--platform-primary-soft`), add `--ease-out`, `--ease-in-out`, `--ease-drawer`, `--duration-press`, `--duration-modal` with the exact values in Target.

2. **`client/src/components/Admin/CreateBookingModal.tsx`**
   - Import `AnimatePresence`, `useReducedMotion` from `framer-motion` (keep `motion`).
   - Remove `if (!isOpen) return null`.
   - Structure:

```tsx
const reduceMotion = useReducedMotion();
const panelTransition = {
  duration: reduceMotion ? 0.15 : 0.28,
  ease: [0.23, 1, 0.32, 1] as const,
};
const panelInitial = reduceMotion
  ? { opacity: 0 }
  : { opacity: 0, scale: 0.96 };
const panelAnimate = reduceMotion
  ? { opacity: 1 }
  : { opacity: 1, scale: 1 };

return (
  <AnimatePresence>
    {isOpen ? (
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4" key="create-booking-modal">
        <motion.div
          className="absolute inset-0 bg-black/50"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={panelTransition}
          onClick={onClose}
          aria-hidden
        />
        <motion.div
          role="dialog"
          aria-modal="true"
          initial={panelInitial}
          animate={panelAnimate}
          exit={panelInitial}
          transition={panelTransition}
          className="relative bg-white rounded-2xl shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto"
          onClick={(e) => e.stopPropagation()}
        >
          {/* existing title + form unchanged */}
        </motion.div>
      </div>
    ) : null}
  </AnimatePresence>
);
```

   - Preserve all existing form fields, handlers, and class names inside the panel.
   - Ensure `useEffect` hooks that load courts/users only run when `isOpen === true` (already partially true; double-check after removing early return).

3. **`client/src/components/Admin/BookingCalendar.tsx` (CreateBooking mount)**  
   Replace `{showCreateModal && ( <CreateBookingModal … /> )}` with always-mounted:

```tsx
<CreateBookingModal
  isOpen={showCreateModal}
  onClose={() => setShowCreateModal(false)}
  onBookingCreated={() => {
    refetchBookings();
    setShowCreateModal(false);
  }}
  selectedDate={selectedDate}
  selectedCourt={selectedCourt}
  selectedTime={selectedTime}
  initialStoreId={lockedStoreId || storeFilterId || undefined}
/>
```

4. **`client/src/components/Admin/BookingCalendar.tsx` (detail modal ~983)**  
   Import `motion`, `AnimatePresence`, `useReducedMotion` if not present. Replace the `{showDetailModal && ( <div className="fixed inset-0 …">…</div> )}` block with the same AnimatePresence + backdrop/panel pattern as step 2. Keep the inner detail content identical. Close handlers stay the same (`setShowDetailModal(false)` etc.).

5. Do **not** migrate `UserManagement.tsx` or other admin modals in this plan.

## Boundaries

- Do NOT touch `CookieConsent.tsx`, PickCourt marketing pages, or Navbar drawer timing.
- Do NOT migrate every Admin modal — only CreateBookingModal + BookingCalendar detail.
- Do NOT add npm dependencies.
- Do NOT change booking business logic, settle forms, or FullCalendar event handlers.
- Do NOT use `scale(0)`, springs with visible bounce, or durations > 500ms.
- Do NOT use `transition: all` / `transition-all` for these shells.
- If file:line drift since commit `49cb2384`, STOP and report.

## Verification

- **Mechanical**: from `client/`, run `npx tsc --noEmit` (expect exit 0).
- **Feel check**:
  1. Open Admin booking calendar →「手動創建預約」: backdrop fades in; panel scales from ~0.96 with opacity; feels snappy (≤300ms).
  2. Close via X / backdrop: **exit is visible** (panel shrinks slightly + fades; backdrop fades). Spamming open/close should not jump from `scale(0)`.
  3. Open a booking detail modal: same enter/exit quality.
  4. DevTools Animations panel at 10% playback: confirm opacity + scale on panel, opacity-only on backdrop; both use ease-out (fast start).
  5. Rendering → `prefers-reduced-motion: reduce`: panel/backdrop fade only, no scale.
- **Done when**: CreateBooking close shows exit animation; detail modal no longer teleports; tokens exist in `:root`; tsc clean.
