# 002 — Add subtle press feedback to shared `.btn-*` classes

- **Status**: DONE (worktree `btn-press-379b9e89`; review **Approve**; pending `/apply-worktree`)
- **Commit**: `49cb2384`
- **Severity**: MEDIUM
- **Category**: Missed opportunities / Physicality & origin / Easing & duration
- **Estimated scope**: 1 file (`globals.css`); small  
- **Depends on**: `001-modal-enter-exit.md` for `--ease-out` / `--duration-press` tokens (if 001 not done, add those two tokens here first)

## Problem

Shared button utilities only animate color. There is no press feedback, and `.btn-outline` uses `transition-all` (animates unintended properties).

`client/src/styles/globals.css:45–59` — current:

```css
/* 全局按鈕樣式 */
.btn-primary {
  @apply bg-primary-600 hover:bg-primary-700 text-white font-semibold py-2 px-4 rounded-lg transition-colors duration-200;
}

.btn-secondary {
  @apply bg-secondary-600 hover:bg-secondary-700 text-white font-semibold py-2 px-4 rounded-lg transition-colors duration-200;
}

.btn-accent {
  @apply bg-accent-500 hover:bg-accent-600 text-gray-900 font-semibold py-2 px-4 rounded-lg transition-colors duration-200;
}

.btn-outline {
  @apply border-2 border-primary-600 text-primary-600 hover:bg-primary-600 hover:text-white font-semibold py-2 px-4 rounded-lg transition-all duration-200;
}
```

Frequency for these controls is **tens/day** in admin/tools — press scale must stay subtle (`0.97`, ≤160ms). Do not add entrance animations or hover scale on `.btn-*`.

## Target

After tokens exist (from 001 or added here):

```css
:root {
  --ease-out: cubic-bezier(0.23, 1, 0.32, 1);
  --duration-press: 160ms;
}
```

Replace the four button blocks with explicit (non-`transition-all`) transitions + `:active` press. Prefer plain CSS beside `@apply` for transform, because Tailwind `@apply` + custom properties is clearer here:

```css
.btn-primary,
.btn-secondary,
.btn-accent,
.btn-outline {
  transition:
    transform var(--duration-press) var(--ease-out),
    background-color 200ms ease,
    color 200ms ease,
    border-color 200ms ease;
}

.btn-primary:active,
.btn-secondary:active,
.btn-accent:active,
.btn-outline:active {
  transform: scale(0.97);
}

.btn-primary:disabled:active,
.btn-secondary:disabled:active,
.btn-accent:disabled:active,
.btn-outline:disabled:active {
  transform: none;
}

@media (prefers-reduced-motion: reduce) {
  .btn-primary:active,
  .btn-secondary:active,
  .btn-accent:active,
  .btn-outline:active {
    transform: none;
  }
}
```

Keep existing color/`@apply` appearance rules, but **remove** `transition-colors duration-200` / `transition-all duration-200` from the `@apply` lines so transitions are not duplicated/conflicting. Example:

```css
.btn-primary {
  @apply bg-primary-600 hover:bg-primary-700 text-white font-semibold py-2 px-4 rounded-lg;
}
.btn-secondary {
  @apply bg-secondary-600 hover:bg-secondary-700 text-white font-semibold py-2 px-4 rounded-lg;
}
.btn-accent {
  @apply bg-accent-500 hover:bg-accent-600 text-gray-900 font-semibold py-2 px-4 rounded-lg;
}
.btn-outline {
  @apply border-2 border-primary-600 text-primary-600 hover:bg-primary-600 hover:text-white font-semibold py-2 px-4 rounded-lg;
}
```

Exact values:

- Press scale: `0.97` (allowed range 0.95–0.98)
- Press duration: `160ms` via `--duration-press`
- Transform easing: `cubic-bezier(0.23, 1, 0.32, 1)` via `--ease-out`
- Color transitions: `200ms ease` (hover/color change → built-in `ease` is correct per AUDIT)

## Repo conventions to follow

- Button primitives are CSS classes in `client/src/styles/globals.css`, consumed as `className="btn-primary"` (e.g. `client/src/components/Admin/EdmSend.tsx`).
- Motion tokens belong on `:root` in the same file (see plan 001).
- Do not invent a React `<Button>` component in this plan.

## Steps

1. Confirm `:root` has `--ease-out` and `--duration-press`. If missing (001 not executed), add them with the exact values above.
2. Edit `client/src/styles/globals.css` `.btn-primary` / `.btn-secondary` / `.btn-accent` / `.btn-outline` `@apply` lines: strip transition utilities.
3. Immediately after those four rules, add the shared `transition` / `:active` / `:disabled:active` / `prefers-reduced-motion` rules from Target.
4. Grep `btn-outline` usages briefly; no markup changes required.

## Boundaries

- Do NOT add press scale to every Tailwind `transition-colors` button across the app — only `.btn-*` shared classes.
- Do NOT add hover `scale`, bounce, or durations > 160ms on transform.
- Do NOT change button colors, padding, or radii.
- Do NOT modify Modal files in this plan (that is 001).
- Do NOT add dependencies.
- If `globals.css` button section drifted since `49cb2384`, STOP and report.

## Verification

- **Mechanical**: `cd client && npx tsc --noEmit` (CSS-only; still expect clean project). Optional: ensure no Tailwind build error if `npm run build` is used locally.
- **Feel check**:
  1. Find a screen using `btn-primary` (e.g. Admin EDM send). Mouse-down: button scales to ~97% within ~160ms; release returns smoothly (CSS transition retargets — interruptible).
  2. Disabled `btn-primary`: no scale on press.
  3. DevTools 10% animation speed: transform uses strong ease-out (front-loaded).
  4. `prefers-reduced-motion: reduce`: colors may still change on hover; **no** scale on `:active`.
- **Done when**: all four `.btn-*` classes share press feedback; `.btn-outline` no longer uses `transition-all`; reduced-motion disables scale.
