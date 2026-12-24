import React from 'react'

interface Option {
    value: string
    label: string
}

interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
    label?: string
    optional?: boolean
    options: Option[]
    error?: string
    placeholder?: string
}

export function Select({ label, optional, options, error, placeholder, className = '', id, ...props }: SelectProps) {
    const fallbackId = React.useId()
    const selectId = id || fallbackId

    return (
        <div className="space-y-1.5 w-full">
            {label && (
                <label htmlFor={selectId} className="text-sm font-medium text-slate-700 dark:text-slate-200 block">
                    {label}
                    {props.required && <span className="text-rose-500 ml-0.5" aria-hidden="true">*</span>}
                    {optional && !props.required && (
                        <span className="ml-1.5 text-xs font-normal text-slate-400 dark:text-slate-500">(Opsional)</span>
                    )}
                </label>
            )}
            <select
                id={selectId}
                aria-label={!label ? (placeholder || 'Pilih opsi') : undefined}
                className={`
          flex h-11 sm:h-10 w-full rounded-md border border-slate-200 bg-white px-3 py-2 text-[16px] sm:text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100
          ring-offset-white dark:ring-offset-slate-950 file:border-0 file:bg-transparent file:text-sm file:font-medium 
          placeholder:text-slate-500 focus-visible:outline-none focus-visible:ring-2 
          focus-visible:ring-brand-600 focus-visible:ring-offset-2 disabled:cursor-not-allowed 
          disabled:opacity-50 transition-all duration-200
          ${error ? 'border-rose-500 focus-visible:ring-rose-500' : 'hover:border-slate-300 dark:hover:border-slate-600'}
          ${className}
        `}
                {...props}
            >
                <option value="" disabled>{placeholder || `Pilih ${label || 'opsi'}...`}</option>
                {options.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                        {opt.label}
                    </option>
                ))}
            </select>
            {error && <p className="text-xs text-rose-500">{error}</p>}
        </div>
    )
}