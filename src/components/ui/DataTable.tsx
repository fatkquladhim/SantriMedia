'use client'

import React, { useState } from 'react'
import {
    ColumnDef,
    flexRender,
    getCoreRowModel,
    getPaginationRowModel,
    getSortedRowModel,
    getFilteredRowModel,
    useReactTable,
    SortingState,
    ColumnFiltersState,
} from '@tanstack/react-table'

import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/Table'
import { Search, ChevronLeft, ChevronRight } from 'lucide-react'

interface DataTableProps<TData, TValue> {
    columns: ColumnDef<TData, TValue>[]
    data: TData[]
    searchKey?: string
    searchPlaceholder?: string
    emptyMessage?: string
    /** Saat disediakan, layar < md merender kartu vertikal bersih tanpa scroll horizontal. */
    renderMobileCard?: (item: TData) => React.ReactNode
}

export function DataTable<TData, TValue>({
    columns,
    data,
    searchKey,
    searchPlaceholder = 'Cari...',
    emptyMessage = 'Tidak ada data yang cocok.',
    renderMobileCard,
}: DataTableProps<TData, TValue>) {
    const [sorting, setSorting] = useState<SortingState>([])
    const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>([])

    const table = useReactTable({
        data,
        columns,
        getCoreRowModel: getCoreRowModel(),
        getPaginationRowModel: getPaginationRowModel(),
        onSortingChange: setSorting,
        getSortedRowModel: getSortedRowModel(),
        onColumnFiltersChange: setColumnFilters,
        getFilteredRowModel: getFilteredRowModel(),
        state: {
            sorting,
            columnFilters,
        },
    })

    const rows = table.getRowModel().rows
    const totalFiltered = table.getFilteredRowModel().rows.length
    const { pageIndex, pageSize } = table.getState().pagination
    const rangeStart = totalFiltered === 0 ? 0 : pageIndex * pageSize + 1
    const rangeEnd = Math.min((pageIndex + 1) * pageSize, totalFiltered)

    return (
        <div className="space-y-3 sm:space-y-4">
            {searchKey && (
                <div className="flex items-center justify-between gap-2">
                    <div className="relative w-full sm:w-80">
                        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={16} aria-hidden="true" />
                        <input
                            aria-label={searchPlaceholder}
                            placeholder={searchPlaceholder}
                            value={(table.getColumn(searchKey)?.getFilterValue() as string) ?? ''}
                            onChange={(event) =>
                                table.getColumn(searchKey)?.setFilterValue(event.target.value)
                            }
                            className="min-h-[44px] w-full pl-10 pr-4 rounded-xl border border-slate-200 bg-white text-[16px] sm:text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/20 focus-visible:border-brand-500 transition-all shadow-xs"
                        />
                    </div>
                </div>
            )}

            {renderMobileCard && (
                <div className="md:hidden space-y-2.5">
                    {rows.length > 0 ? (
                        rows.map((row) => (
                            <div key={row.id}>{renderMobileCard(row.original)}</div>
                        ))
                    ) : (
                        <div className="rounded-2xl border border-dashed border-slate-200 bg-white px-4 py-10 text-center text-sm text-slate-500">
                            {emptyMessage}
                        </div>
                    )}
                </div>
            )}

            <div className={renderMobileCard ? 'hidden md:block rounded-2xl border border-slate-200/90 bg-white overflow-x-auto w-full shadow-xs' : 'rounded-2xl border border-slate-200/90 bg-white overflow-x-auto w-full shadow-xs'}>
                <Table className="min-w-[600px]">
                    <TableHeader>
                        {table.getHeaderGroups().map((headerGroup) => (
                            <TableRow key={headerGroup.id} className="hover:bg-transparent bg-slate-50/70">
                                {headerGroup.headers.map((header) => (
                                    <TableHead key={header.id} className="py-3.5 text-xs font-bold tracking-wider text-slate-500 uppercase">
                                        {header.isPlaceholder
                                            ? null
                                            : flexRender(
                                                header.column.columnDef.header,
                                                header.getContext()
                                            )}
                                    </TableHead>
                                ))}
                            </TableRow>
                        ))}
                    </TableHeader>
                    <TableBody>
                        {rows.length > 0 ? (
                            rows.map((row) => (
                                <TableRow
                                    key={row.id}
                                    data-state={row.getIsSelected() && 'selected'}
                                    className="hover:bg-brand-50/30 transition-colors"
                                >
                                    {row.getVisibleCells().map((cell) => (
                                        <TableCell key={cell.id} className="py-3.5">
                                            {flexRender(cell.column.columnDef.cell, cell.getContext())}
                                        </TableCell>
                                    ))}
                                </TableRow>
                            ))
                        ) : (
                            <TableRow>
                                <TableCell colSpan={columns.length} className="h-28 text-center text-sm text-slate-500">
                                    {emptyMessage}
                                </TableCell>
                            </TableRow>
                        )}
                    </TableBody>
                </Table>
            </div>

            {totalFiltered > 0 && (
                <div className="flex items-center justify-between gap-3 px-1">
                    <p className="text-xs sm:text-sm text-slate-500 font-medium">
                        Menampilkan {rangeStart}-{rangeEnd} dari {totalFiltered} data
                    </p>
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={() => table.previousPage()}
                            aria-label="Halaman sebelumnya"
                            disabled={!table.getCanPreviousPage()}
                            className="flex min-h-[44px] min-w-[44px] sm:min-h-[38px] sm:min-w-[38px] items-center justify-center p-2 rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-brand-50 hover:text-brand-600 hover:border-brand-200 disabled:opacity-40 disabled:cursor-not-allowed transition-all shadow-xs"
                        >
                            <ChevronLeft size={18} aria-hidden="true" />
                        </button>

                        <button
                            type="button"
                            onClick={() => table.nextPage()}
                            aria-label="Halaman berikutnya"
                            disabled={!table.getCanNextPage()}
                            className="flex min-h-[44px] min-w-[44px] sm:min-h-[38px] sm:min-w-[38px] items-center justify-center p-2 rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-brand-50 hover:text-brand-600 hover:border-brand-200 disabled:opacity-40 disabled:cursor-not-allowed transition-all shadow-xs"
                        >
                            <ChevronRight size={18} aria-hidden="true" />
                        </button>
                    </div>
                </div>
            )}
        </div>
    )
}
