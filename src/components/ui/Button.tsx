import React from 'react';
import { Loader2 } from 'lucide-react';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'accent' | 'outline' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  loading?: boolean;
  icon?: React.ReactNode;
}

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  icon,
  children,
  className = '',
  disabled,
  type = 'button',
  ...rest
}: ButtonProps) {
  const base =
    'inline-flex items-center justify-center gap-2 font-medium rounded-lg transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1F4A38] focus-visible:ring-offset-2 dark:focus-visible:ring-[#3E8B6B] disabled:opacity-50 disabled:pointer-events-none cursor-pointer select-none whitespace-nowrap';

  const variants: Record<NonNullable<ButtonProps['variant']>, string> = {
    primary:
      'bg-[#1F4A38] hover:bg-[#17382A] text-[#FAF8F5] dark:bg-[#3E8B6B] dark:hover:bg-[#4CA37E] dark:text-[#111311] shadow-xs',
    secondary:
      'bg-[#EAE6F5] hover:bg-[#DDD7EE] text-[#4A3E73] dark:bg-[#272336] dark:hover:bg-[#312B44] dark:text-[#CFC6EE]',
    accent:
      'bg-[#C86442] hover:bg-[#AD5132] text-white dark:bg-[#DF7B57] dark:hover:bg-[#EA8B69] dark:text-[#111311] shadow-xs',
    outline:
      'border border-[#E5E0D8] dark:border-[#2A2F2A] bg-white dark:bg-[#181B18] hover:bg-[#F3EFE9] dark:hover:bg-[#202420] text-[#1C1E1C] dark:text-[#F2EFE9]',
    ghost:
      'bg-transparent hover:bg-[#F3EFE9] dark:hover:bg-[#202420] text-[#5C615C] dark:text-[#A1A69F] hover:text-[#1C1E1C] dark:hover:text-[#F2EFE9]',
    danger:
      'bg-[#B9382C] hover:bg-[#992C22] text-white shadow-xs',
  };

  const sizes: Record<NonNullable<ButtonProps['size']>, string> = {
    sm: 'text-xs px-3 py-1.5 min-h-[34px]',
    md: 'text-sm px-4 py-2 min-h-[40px]',
    lg: 'text-sm px-5 py-2.5 min-h-[44px]',
  };

  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`${base} ${variants[variant]} ${sizes[size]} ${className}`}
      {...rest}
    >
      {loading ? <Loader2 className="w-4 h-4 animate-spin shrink-0" /> : icon}
      {children}
    </button>
  );
}
