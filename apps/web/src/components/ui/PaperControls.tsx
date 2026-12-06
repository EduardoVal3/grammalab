import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Link, type LinkProps } from 'react-router-dom';

type PaperVariant = 'primary' | 'secondary' | 'ink';

interface BaseProps {
  variant?: PaperVariant;
  withRivet?: boolean;
  className?: string;
  children: ReactNode;
}

function getVariantClasses(variant: PaperVariant): string {
  switch (variant) {
    case 'primary':
      return 'surface-crimson text-[var(--pulp-bright)] hover:brightness-105 active:translate-y-px';
    case 'ink':
      return 'bg-[var(--ink-charcoal)] text-[var(--pulp-bright)] border border-black/65 shadow-[var(--shadow-tab)] hover:bg-[#312c26] active:translate-y-px';
    case 'secondary':
    default:
      return 'surface-pulp-tab text-[var(--ink-charcoal)] hover:bg-[var(--pulp-bright)] active:translate-y-px';
  }
}

export function DieCutSideNotches() {
  return (
    <>
      <span aria-hidden="true" className="slot-notch-left" />
      <span aria-hidden="true" className="slot-notch-right" />
    </>
  );
}

function RivetEar({ variant }: { variant: PaperVariant }) {
  const isCrimson = variant === 'primary';
  return (
    <span
      aria-hidden="true"
      className={`pointer-events-none absolute -right-4 top-1/2 flex h-4 w-4 -translate-y-1/2 items-center justify-center rounded-r-[1px] border border-l-0 ${
        isCrimson
          ? 'border-[#745e42] bg-[#d9c9af] shadow-[2px_3px_5px_rgba(30,21,10,0.32)]'
          : 'border-[#846f52] bg-[#e2d7c5] shadow-[1px_2px_4px_rgba(30,21,10,0.24)]'
      }`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-[var(--ink-charcoal)]/75 shadow-[inset_0_1px_1px_rgba(0,0,0,0.45)]" />
    </span>
  );
}

export function PaperButton({
  variant = 'primary',
  withRivet = false,
  className = '',
  children,
  type = 'button',
  ...rest
}: BaseProps & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type={type}
      className={`relative inline-flex cursor-pointer items-center justify-center gap-2 rounded-[1px] px-5 py-2.5 text-sm font-semibold tracking-[0.01em] transition-[transform,filter,background-color] duration-150 disabled:cursor-not-allowed disabled:opacity-65 disabled:saturate-75 ${getVariantClasses(variant)} ${withRivet ? 'mr-4' : ''} ${className}`}
      {...rest}
    >
      <span aria-hidden="true" className="slot-notch-left" />
      {!withRivet && <span aria-hidden="true" className="slot-notch-right" />}
      <span>{children}</span>
      {withRivet && <RivetEar variant={variant} />}
    </button>
  );
}

export function PaperLinkButton({
  variant = 'primary',
  withRivet = false,
  className = '',
  children,
  ...rest
}: BaseProps & LinkProps) {
  return (
    <Link
      className={`relative inline-flex items-center justify-center gap-2 rounded-[1px] px-5 py-2.5 text-sm font-semibold tracking-[0.01em] transition-[transform,filter,background-color] duration-150 ${getVariantClasses(variant)} ${withRivet ? 'mr-4' : ''} ${className}`}
      {...rest}
    >
      <span aria-hidden="true" className="slot-notch-left" />
      {!withRivet && <span aria-hidden="true" className="slot-notch-right" />}
      <span>{children}</span>
      {withRivet && <RivetEar variant={variant} />}
    </Link>
  );
}

export function PaperPlateTab({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`surface-pulp-tab relative inline-flex max-w-full min-w-0 items-center gap-2 rounded-[1px] px-4 py-1.5 text-xs font-bold tracking-[0.04em] text-[var(--ink-charcoal)] sm:px-5 ${className}`}
    >
      <DieCutSideNotches />
      <span className="min-w-0 truncate">{children}</span>
    </div>
  );
}
