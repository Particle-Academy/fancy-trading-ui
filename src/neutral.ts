/**
 * react-fancy's outline Badge has no neutral intent: without a `color` it paints fixed
 * zinc classes. These are the same colours, read through the kit's tokens.
 */
export const neutralBadge =
  "border-[color:var(--fancy-p-neutral-300,var(--color-zinc-300))] text-[color:var(--fancy-text-soft,var(--color-zinc-700))] dark:border-[color:var(--fancy-p-neutral-600,var(--color-zinc-600))] dark:text-[color:var(--fancy-text-soft-dark,var(--color-zinc-300))]";

/** The same for the soft Badge. */
export const neutralSoftBadge =
  "bg-[color:var(--fancy-surface-muted,var(--color-zinc-100))] text-[color:var(--fancy-text-soft,var(--color-zinc-700))] dark:bg-[color:var(--fancy-p-neutral-900,var(--color-zinc-900))]/30 dark:text-[color:var(--fancy-text-soft-dark,var(--color-zinc-300))]";

/**
 * react-fancy's Callout has no neutral intent, only fixed zinc classes. These are
 * the same colours, read through the kit's tokens.
 */
export const neutralCallout =
  "border-[color:var(--fancy-p-neutral-500,var(--color-zinc-500))] bg-[color:var(--fancy-p-neutral-50,var(--color-zinc-50))] text-[color:var(--fancy-p-neutral-900,var(--color-zinc-900))] dark:border-[color:var(--fancy-p-neutral-400,var(--color-zinc-400))] dark:bg-[color:var(--fancy-p-neutral-950,var(--color-zinc-950))]/50 dark:text-[color:var(--fancy-p-neutral-100,var(--color-zinc-100))]";
