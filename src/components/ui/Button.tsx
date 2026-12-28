import * as React from "react"
import { cn } from "@/lib/utils"

export interface ButtonProps
    extends React.ButtonHTMLAttributes<HTMLButtonElement> {
    variant?: 'default' | 'destructive' | 'outline' | 'secondary' | 'ghost' | 'link' | 'success'
    size?: 'default' | 'sm' | 'lg' | 'icon'
    isLoading?: boolean
    tooltip?: string
}

const variants = {
    default: 'bg-brand-600 text-white hover:bg-brand-700 shadow-sm',
    destructive: 'bg-rose-600 text-white hover:bg-rose-700 shadow-sm',
    outline: 'border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800',
    secondary: 'bg-slate-100 text-slate-900 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700',
    ghost: 'hover:bg-slate-100 text-slate-600 dark:text-slate-300 dark:hover:bg-slate-800',
    link: 'text-brand-600 dark:text-brand-400 underline-offset-4 hover:underline p-0 h-auto',
    success: 'bg-brand-600 text-white hover:bg-brand-700 shadow-sm',
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
    ({ className, variant = "default", size = "default", isLoading = false, tooltip, children, ...props }, ref) => {
        return (
            <button
                ref={ref}
                title={tooltip}
                disabled={isLoading || props.disabled}
                className={cn(
                    "inline-flex items-center justify-center gap-2 rounded-md text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-1 disabled:pointer-events-none disabled:opacity-50",
                    variants[variant],
                    {
                        "h-11 px-4 sm:h-10": size === "default",
                        "h-11 px-3 sm:h-9": size === "sm",
                        "h-11 px-8": size === "lg",
                        "h-11 w-11 sm:h-10 sm:w-10": size === "icon",
                    },
                    className
                )}
                {...props}
            >

                <span className={cn("inline-flex items-center justify-center gap-2", isLoading && "opacity-70")}>
                    {children}
                </span>

                {isLoading && (
                    <svg
                        className="animate-spin h-4 w-4"
                        viewBox="0 0 24 24"
                        fill="none"
                    >
                        <circle
                            cx="12"
                            cy="12"
                            r="10"
                            stroke="currentColor"
                            strokeWidth="4"
                            className="opacity-25"
                        />
                        <path
                            fill="currentColor"
                            className="opacity-75"
                            d="M12 2a10 10 0 00-10 10h4a6 6 0 016-6V2z"
                        />
                    </svg>
                )}

            </button>
        )
    }
)

Button.displayName = "Button"

export { Button }