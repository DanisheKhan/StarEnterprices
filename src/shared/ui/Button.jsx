import { cn } from '@/shared/lib/cn';
import { Check, Loader2 } from 'lucide-react';

const base =
  'inline-flex items-center justify-center gap-1.5 font-medium ' +
  'transition-all duration-150 focus-visible:outline focus-visible:outline-2 ' +
  'focus-visible:outline-offset-2 focus-visible:outline-accent ' +
  'disabled:opacity-50 disabled:pointer-events-none cursor-pointer whitespace-nowrap shrink-0 select-none';

const variants = {
  solid: 'bg-accent text-accent-fg hover:opacity-95 active:scale-[0.99] shadow-2xs font-semibold',
  primary: 'bg-accent text-accent-fg hover:opacity-95 active:scale-[0.99] shadow-xs font-semibold',
  outline: 'border border-border text-text bg-surface hover:bg-surface-subtle hover:border-border-strong active:scale-[0.99] shadow-2xs font-medium',
  danger: 'bg-danger text-white hover:opacity-95 active:scale-[0.99] font-semibold',
  subtle: 'bg-surface-subtle text-text border border-border hover:bg-surface-hover active:scale-[0.99] font-medium',
  sage: 'bg-accent text-accent-fg hover:opacity-95 active:scale-[0.99] shadow-2xs font-semibold',
};

const sizes = {
  sm: 'h-8 px-2.5 text-xs rounded-lg',
  md: 'h-9 px-3.5 text-xs sm:text-sm rounded-lg',
  lg: 'h-10 px-4 text-sm rounded-lg',
  pill: 'h-9 px-4 text-xs sm:text-sm rounded-full',
};

/**
 * @param {Object} props
 * @param {'solid'|'primary'|'outline'|'danger'|'subtle'|'sage'} [props.variant]
 * @param {'sm'|'md'|'lg'|'pill'} [props.size]
 * @param {boolean} [props.pending]
 * @param {boolean} [props.success]
 * @param {import('react').ElementType} [props.as]
 * @param {string} [props.className]
 * @param {import('react').ReactNode} props.children
 */
export function Button({
  variant = 'solid',
  size = 'md',
  pending = false,
  success = false,
  as: Tag = 'button',
  className,
  children,
  ...rest
}) {
  const isButton = Tag === 'button';
  return (
    <Tag
      className={cn(
        base,
        variants[variant] || variants.solid,
        sizes[size],
        success && 'bg-brand-sage text-white border-brand-sage',
        className
      )}
      {...(isButton ? { type: rest.type ?? 'button', disabled: pending || rest.disabled } : {})}
      aria-busy={pending || undefined}
      {...rest}
    >
      {pending ? (
        <Loader2 size={14} className="animate-spin shrink-0" aria-hidden="true" />
      ) : success ? (
        <Check size={14} className="shrink-0" aria-hidden="true" />
      ) : null}
      {children}
    </Tag>
  );
}
