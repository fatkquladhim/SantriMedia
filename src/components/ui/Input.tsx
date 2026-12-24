import * as React from "react"
import { cn } from "@/lib/utils"

export interface InputProps
    extends React.InputHTMLAttributes<HTMLInputElement> {
    error?: string
    label?: string
    optional?: boolean
}

const Input = React.forwardRef<HTMLInputElement, InputProps>(
    ({ className, type, error, label, optional, id, ...props }, ref) => {
        const fallbackId = React.useId()
        const inputId = id || fallbackId

        return (
            <div className="w-full">
                {label && (
                    <label htmlFor={inputId} className="block text-sm font-medium text-slate-700 dark:text-slate-200 mb-1.5">
                        {label}
                        {props.required && <span className="text-rose-500 ml-0.5" aria-hidden="true">*</span>}
                        {optional && !props.required && (
                            <span className="ml-1.5 text-xs font-normal text-slate-400 dark:text-slate-500">(Opsional)</span>
                        )}
                    </label>
                )}
                <input
                    type={type}
                    className={cn(
                        "flex min-h-[44px] w-full rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-[16px] text-slate-900 dark:text-slate-100 shadow-sm file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:border-brand-400 disabled:cursor-not-allowed disabled:opacity-50 sm:text-sm",
                        error && "border-red-500 focus-visible:ring-red-500",
                        className
                    )}
                    ref={ref}
                    id={inputId}
                    {...props}
                />
                {error && (
                    <p className="mt-1.5 text-sm text-red-500">{error}</p>
                )}
            </div>
        )
    }
)
Input.displayName = "Input"

export { Input }
