// Layanan ekspor dan impor Excel (.xlsx/.csv) serta Word (.docx) untuk modul inventaris alat.

import ExcelJS from 'exceljs'
import Papa from 'papaparse'
import { Alat, HargaSewaItem, Sewa, StaffAlatProfil } from './staffAlatTypes'
import { mapKondisiToLabel } from './staffAlatTypes'

const THIN_BORDER: Partial<ExcelJS.Borders> = {
    top: { style: 'thin', color: { argb: 'FFE2E8F0' } },
    bottom: { style: 'thin', color: { argb: 'FFE2E8F0' } },
    left: { style: 'thin', color: { argb: 'FFE2E8F0' } },
    right: { style: 'thin', color: { argb: 'FFE2E8F0' } },
}

function columnIndexToLetter(colIdx: number): string {
    let letter = ''
    let n = colIdx
    while (n > 0) {
        const mod = (n - 1) % 26
        letter = String.fromCharCode(65 + mod) + letter
        n = Math.floor((n - 1) / 26)
    }
    return letter
}

interface StyledSheetOptions {
    title: string
    subtitle?: string
    headers: string[]
    rows: (string | number)[][]
    widths: number[]
    currencyCols?: number[]
    centerCols?: number[]
}

function addStyledReportWorksheet(workbook: ExcelJS.Workbook, name: string, opts: StyledSheetOptions) {
    const worksheet = workbook.addWorksheet(name, {
        views: [{ state: 'frozen', ySplit: 4 }],
    })
    const colCount = opts.headers.length
    const endCol = columnIndexToLetter(colCount)

    const titleRow = worksheet.addRow([opts.title])
    titleRow.height = 24
    titleRow.getCell(1).font = { name: 'Calibri', size: 13, bold: true, color: { argb: 'FF0F172A' } }
    titleRow.getCell(1).alignment = { vertical: 'middle', horizontal: 'left' }
    if (colCount > 1) worksheet.mergeCells(`A1:${endCol}1`)

    const subText = opts.subtitle || `Diekspor: ${new Date().toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' })}`
    const subRow = worksheet.addRow([subText])
    subRow.height = 18
    subRow.getCell(1).font = { name: 'Calibri', size: 10, italic: true, color: { argb: 'FF64748B' } }
    subRow.getCell(1).alignment = { vertical: 'middle', horizontal: 'left' }
    if (colCount > 1) worksheet.mergeCells(`A2:${endCol}2`)

    worksheet.addRow([]).height = 8

    const headerRow = worksheet.addRow(opts.headers)
    headerRow.height = 26
    headerRow.eachCell((cell) => {
        cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } }
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0284C7' } }
        cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true }
        cell.border = THIN_BORDER
    })

    opts.rows.forEach((values, rowIdx) => {
        const row = worksheet.addRow(values)
        row.height = 21
        const isZebra = rowIdx % 2 === 1
        row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
            if (isZebra) {
                cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } }
            }
            cell.font = { name: 'Calibri', size: 10, color: { argb: 'FF1E293B' } }
            cell.border = THIN_BORDER
            if (opts.currencyCols?.includes(colNumber)) {
                cell.numFmt = '"Rp "#,##0'
                cell.alignment = { vertical: 'middle', horizontal: 'right' }
            } else if (opts.centerCols?.includes(colNumber)) {
                cell.alignment = { vertical: 'middle', horizontal: 'center' }
            } else {
                cell.alignment = { vertical: 'middle', horizontal: 'left', wrapText: true }
            }
        })
    })

    opts.widths.forEach((width, idx) => {
        worksheet.getColumn(idx + 1).width = width
    })

    worksheet.autoFilter = `A4:${endCol}4`
    return worksheet
}

async function downloadWorkbook(workbook: ExcelJS.Workbook, fileName: string) {
    const buffer = await workbook.xlsx.writeBuffer()
    const url = URL.createObjectURL(new Blob([buffer], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    }))
    const link = document.createElement('a')
    link.href = url
    link.download = fileName
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

type SpreadsheetSheet = { name: string; rows: string[][] }

async function readSpreadsheet(file: File): Promise<SpreadsheetSheet[]> {
    const filename = file.name.toLowerCase()
    if (filename.endsWith('.xls')) {
        throw new Error('Format .xls tidak didukung. Simpan file sebagai .xlsx atau .csv.')
    }
    if (filename.endsWith('.csv')) {
        const result = Papa.parse<string[]>(await file.text(), { skipEmptyLines: true })
        if (result.errors.length > 0) {
            throw new Error(`CSV tidak valid: ${result.errors[0].message}`)
        }
        const rows = result.data.map((row) => row.map((value, index) =>
            index === 0 ? value.replace(/^\uFEFF/, '') : value,
        ))
        return [{ name: 'Data', rows }]
    }
    if (!filename.endsWith('.xlsx')) {
        throw new Error('Format file tidak didukung. Gunakan .xlsx atau .csv.')
    }

    const workbook = new ExcelJS.Workbook()
    await workbook.xlsx.load(await file.arrayBuffer())
    return workbook.worksheets.map((worksheet) => ({
        name: worksheet.name,
        rows: worksheet.getSheetValues().slice(1).map((row) => {
            const values = Array.isArray(row) ? row.slice(1) : []
            return values.map((value) => {
                if (value === null || value === undefined) return ''
                if (typeof value === 'object' && 'text' in value) return String(value.text)
                if (typeof value === 'object' && 'result' in value) return String(value.result ?? '')
                return String(value)
            })
        }),
    }))
}

export async function downloadAlatExcel(alatList: Alat[], fileName = 'Data_Alat_Mediatech.xlsx') {
    const workbook = new ExcelJS.Workbook()
    addStyledReportWorksheet(workbook, 'Data Alat', {
        title: 'LAPORAN DATA INVENTARIS ALAT MEDIATECH',
        headers: ['No', 'Nama Alat', 'Kategori', 'Kondisi', 'Jumlah Total', 'Serial Number', 'Lokasi Penyimpanan', 'Keterangan'],
        rows: (alatList || []).map((item, idx) => [
            idx + 1,
            item.nama,
            item.kategori,
            mapKondisiToLabel(item.kondisi),
            item.jumlah || 1,
            item.serial_number || '',
            item.lokasi_penyimpanan || '',
            item.keterangan || '',
        ]),
        widths: [6, 36, 16, 24, 14, 20, 22, 34],
        centerCols: [1, 5],
    })
    await downloadWorkbook(workbook, fileName)
}

export async function downloadAlatTemplateExcel(categories: string[] = [], fileName = 'Template_Import_Alat.xlsx') {
    const sampleKat = categories[0] || 'Kamera'
    const workbook = new ExcelJS.Workbook()
    addStyledReportWorksheet(workbook, 'Template Alat', {
        title: 'TEMPLATE IMPOR DATA ALAT MEDIATECH',
        subtitle: `Kategori terdaftar: ${categories.join(', ') || 'Sesuaikan kamus kategori aktif'}`,
        headers: ['Nama Alat', 'Kategori', 'Kondisi', 'Jumlah Total', 'Serial Number', 'Lokasi Penyimpanan', 'Keterangan'],
        rows: [
            ['Sony A7 IV Body', sampleKat, 'Baik', 1, 'SN-SONYA74-01', 'Lemari Kamera A1', 'Contoh baris (hapus atau ganti dengan data asli)'],
        ],
        widths: [34, 18, 22, 14, 20, 24, 38],
        centerCols: [4],
    })
    await downloadWorkbook(workbook, fileName)
}

export async function downloadSewaExcel(sewaList: Sewa[], fileName = 'Data_Penyewaan_Mediatech.xlsx') {
    const workbook = new ExcelJS.Workbook()
    addStyledReportWorksheet(workbook, 'Transaksi Sewa', {
        title: 'LAPORAN TRANSAKSI PENYEWAAN ALAT MEDIATECH',
        headers: [
            'No', 'Nama Penyewa', 'Jenis', 'Barang Disewa', 'Kategori',
            'Tanggal Penyewaan', 'Tanggal Pengembalian', 'Harga Sewa',
            'Status Pembayaran', 'Status Pengembalian', 'Jaminan', 'Catatan',
        ],
        rows: (sewaList || []).map((item, idx) => [
            idx + 1,
            item.namaPenyewa,
            item.jenis,
            (item.items || []).map((i) => `${i.namaAlat || i.alat?.nama || '(alat terhapus)'} (${i.jumlah || 1}x)`).join(', '),
            item.kategori,
            item.tanggalPenyewaan,
            item.tanggalPengembalian,
            item.hargaSewa,
            item.status,
            item.statusPengembalian,
            item.jaminan || '',
            item.catatan || '',
        ]),
        widths: [6, 22, 12, 42, 14, 16, 16, 16, 18, 20, 18, 28],
        currencyCols: [8],
        centerCols: [1],
    })
    await downloadWorkbook(workbook, fileName)
}

export async function downloadTarifExcel(hargaSewaList: HargaSewaItem[], fileName = 'Mediatech_Tarif_Harga_Sewa.xlsx') {
    const workbook = new ExcelJS.Workbook()
    addStyledReportWorksheet(workbook, 'Tarif Harga', {
        title: 'DAFTAR TARIF HARGA SEWA ALAT MEDIATECH',
        headers: ['ID Tarif', 'Nama Alat', 'Kategori', 'Jumlah Unit', 'Harga Sewa (Rp)'],
        rows: (hargaSewaList || []).map((item) => [
            item.id,
            item.namaAlat,
            item.kategori,
            item.jumlah || 1,
            item.harga || 0,
        ]),
        widths: [36, 36, 16, 14, 18],
        currencyCols: [5],
        centerCols: [4],
    })
    await downloadWorkbook(workbook, fileName)
}

export interface BackupPayload {
    alat: Alat[]
    sewa: Sewa[]
    hargaSewaList: HargaSewaItem[]
    profil: StaffAlatProfil
}

export async function downloadExcelBackup(payload: BackupPayload, fileName = 'Mediatech_An_Nur_II_Data.xlsx') {
    const workbook = new ExcelJS.Workbook()

    addStyledReportWorksheet(workbook, 'Data Alat', {
        title: 'LAPORAN DATA ALAT MEDIATECH',
        headers: ['No', 'Nama Alat', 'Kategori', 'Kondisi', 'Jumlah Total', 'Serial Number', 'Lokasi Penyimpanan', 'Keterangan'],
        rows: (payload.alat || []).map((item, idx) => [
            idx + 1,
            item.nama,
            item.kategori,
            mapKondisiToLabel(item.kondisi),
            item.jumlah || 1,
            item.serial_number || '',
            item.lokasi_penyimpanan || '',
            item.keterangan || '',
        ]),
        widths: [6, 34, 16, 24, 14, 20, 22, 30],
        centerCols: [1, 5],
    })

    addStyledReportWorksheet(workbook, 'Transaksi Sewa', {
        title: 'LAPORAN TRANSAKSI PENYEWAAN',
        headers: ['Nama Penyewa', 'Jenis', 'Barang Disewa', 'Kategori', 'Tanggal Penyewaan', 'Tanggal Pengembalian', 'Total Harga (Rp)', 'Status Pembayaran', 'Status Pengembalian', 'Jaminan'],
        rows: (payload.sewa || []).map((item) => [
            item.namaPenyewa,
            item.jenis,
            (item.items || []).map((i) => `${i.namaAlat || i.alat?.nama || ''} (${i.jumlah}x)`).join(', '),
            item.kategori,
            item.tanggalPenyewaan,
            item.tanggalPengembalian,
            item.hargaSewa,
            item.status,
            item.statusPengembalian,
            item.jaminan || '',
        ]),
        widths: [22, 12, 40, 14, 16, 16, 18, 18, 20, 18],
        currencyCols: [7],
    })

    addStyledReportWorksheet(workbook, 'Tarif Harga', {
        title: 'DAFTAR TARIF HARGA SEWA',
        headers: ['Nama Alat', 'Kategori', 'Jumlah Unit', 'Harga Sewa (Rp)'],
        rows: (payload.hargaSewaList || []).map((item) => [
            item.namaAlat,
            item.kategori,
            item.jumlah || 1,
            item.harga,
        ]),
        widths: [36, 16, 14, 18],
        currencyCols: [4],
        centerCols: [3],
    })

    addStyledReportWorksheet(workbook, 'Profil & Kas', {
        title: 'PROFIL & KAS MEDIATECH',
        headers: ['Nama Staff', 'Menjabat Sejak', 'Saldo / Kas Uang Alat (Rp)'],
        rows: [[
            payload.profil?.namaStaff || 'Pengurus Mediatech',
            payload.profil?.sejak || '2026',
            payload.profil?.uangAlat || 0,
        ]],
        widths: [28, 18, 26],
        currencyCols: [3],
    })

    await downloadWorkbook(workbook, fileName)
}

export interface ParsedAlatItem {
    nama: string
    kategori: string
    kondisi: string
    jumlah: number
    serial_number: string
    lokasi_penyimpanan: string
    keterangan: string
}

export interface ParsedTarifItem {
    namaAlat: string
    kategori: 'Umum' | 'Paket Santri'
    jumlah: number
    harga: number
}

function cleanItemName(str: string): string {
    if (!str) return ''
    return str.replace(/^[0-9]+[\.\)\-\s]+/, '').trim()
}

function isHeaderOrFooterText(str: string): boolean {
    const lower = str.toLowerCase().trim()
    if (!lower) return true
    if (lower.startsWith('laporan ') || lower.startsWith('template ') || lower.startsWith('diekspor:')) return true
    const invalidTerms = [
        'no', 'no.', 'nomor', 'nama', 'nama alat', 'nama barang', 'item', 'peralatan',
        'kategori', 'kondisi', 'jumlah', 'jumlah total', 'qty', 'stok', 'keterangan', 'status',
        'serial number', 'lokasi', 'lokasi penyimpanan',
        'total', 'subtotal', 'daftar alat', 'inventaris', 'mengetahui', 'diperiksa oleh',
        'catatan', 'table', 'no/nama', 'no / nama',
    ]
    return invalidTerms.includes(lower)
}

export function parseKondisi(str: string): string {
    const s = str.toLowerCase()
    if (s.includes('rusak bisa') || s.includes('rusak ringan')) return 'Rusak Bisa Digunakan'
    if (s.includes('rusak tidak') || s.includes('rusak berat')) return 'Rusak Tidak Bisa Digunakan'
    if (s.includes('perbaikan') || s.includes('servis') || s.includes('maintenance')) return 'Perbaikan'
    if (s.includes('hilang')) return 'Hilang'
    if (s.includes('baik') || s.includes('normal') || s.includes('bagus')) return 'Baik'
    return 'Baik'
}

export async function parseAlatFile(file: File, defaultCategory = 'Kamera'): Promise<ParsedAlatItem[]> {
    const filename = file.name.toLowerCase()
    const extracted: ParsedAlatItem[] = []

    if (filename.endsWith('.xlsx') || filename.endsWith('.xls') || filename.endsWith('.csv')) {
        const sheets = await readSpreadsheet(file)
        sheets.forEach(({ name: sheetName, rows: raw2DRows }) => {
            if (!raw2DRows || raw2DRows.length === 0) return

            let sheetDefaultCategory = defaultCategory
            const trimmedSheetName = sheetName.trim()
            if (trimmedSheetName && !trimmedSheetName.toLowerCase().startsWith('sheet') && !trimmedSheetName.toLowerCase().startsWith('data') && !trimmedSheetName.toLowerCase().startsWith('template')) {
                sheetDefaultCategory = trimmedSheetName
            }

            let headerRowIndex = -1
            let namaColIdx = -1
            let kategoriColIdx = -1
            let kondisiColIdx = -1
            let jumlahColIdx = -1
            let snColIdx = -1
            let lokasiColIdx = -1
            let ketColIdx = -1

            for (let r = 0; r < Math.min(raw2DRows.length, 15); r++) {
                const rowCells = (raw2DRows[r] || []).map((c) => String(c || '').trim().toLowerCase())
                if (rowCells.some((c) => c.startsWith('laporan ') || c.startsWith('template ') || c.startsWith('diekspor:'))) continue
                const hasNama = rowCells.some((c) => c.includes('nama') || c.includes('barang') || c.includes('item') || c.includes('peralatan') || c.includes('uraian') || c === 'alat')
                const hasKategori = rowCells.some((c) => c.includes('kategori') || c.includes('category') || c.includes('jenis'))
                const hasKondisi = rowCells.some((c) => c.includes('kondisi') || c.includes('status') || c.includes('keadaan'))
                const hasJumlah = rowCells.some((c) => c.includes('jumlah') || c.includes('qty') || c.includes('stok') || c.includes('banyak') || c.includes('unit') || c.includes('pcs'))

                if (hasNama || (hasKategori && hasJumlah) || (hasKondisi && hasJumlah)) {
                    headerRowIndex = r
                    rowCells.forEach((cellText, colIdx) => {
                        if (!cellText) return
                        if (namaColIdx === -1 &&
                            (cellText.includes('nama') || cellText.includes('barang') || cellText.includes('item') || cellText.includes('peralatan') || cellText.includes('uraian') || cellText === 'alat') &&
                            !cellText.includes('kategori') && !cellText.includes('kondisi') && !cellText.includes('jumlah') && !cellText.includes('status')) {
                            namaColIdx = colIdx
                        } else if (kategoriColIdx === -1 && (cellText.includes('kategori') || cellText.includes('category') || cellText.includes('jenis'))) {
                            kategoriColIdx = colIdx
                        } else if (kondisiColIdx === -1 && (cellText.includes('kondisi') || cellText.includes('status') || cellText.includes('keadaan'))) {
                            kondisiColIdx = colIdx
                        } else if (jumlahColIdx === -1 && (cellText.includes('jumlah') || cellText.includes('qty') || cellText.includes('stok') || cellText.includes('banyak') || cellText.includes('unit') || cellText.includes('pcs'))) {
                            jumlahColIdx = colIdx
                        } else if (snColIdx === -1 && (cellText.includes('serial') || cellText === 'sn' || cellText === 'no seri')) {
                            snColIdx = colIdx
                        } else if (lokasiColIdx === -1 && (cellText.includes('lokasi') || cellText.includes('rak') || cellText.includes('lemari') || cellText.includes('tempat'))) {
                            lokasiColIdx = colIdx
                        } else if (ketColIdx === -1 && (cellText.includes('keterangan') || cellText.includes('catatan') || cellText.includes('deskripsi') || cellText === 'ket')) {
                            ketColIdx = colIdx
                        }
                    })
                    break
                }
            }

            const startRow = headerRowIndex !== -1 ? headerRowIndex + 1 : 0
            for (let r = startRow; r < raw2DRows.length; r++) {
                const rowArr = raw2DRows[r]
                if (!rowArr || rowArr.length === 0) continue

                let nama = ''
                let kategori = sheetDefaultCategory
                let kondisiStr = 'Baik'
                let jumlah = 1
                let serialNumber = ''
                let lokasiPenyimpanan = ''
                let keterangan = ''

                if (headerRowIndex !== -1 && namaColIdx !== -1 && rowArr[namaColIdx] !== undefined) {
                    nama = String(rowArr[namaColIdx] || '').trim()
                }
                if (!nama || isHeaderOrFooterText(nama) || !isNaN(Number(nama))) {
                    for (let c = 0; c < rowArr.length; c++) {
                        const val = String(rowArr[c] || '').trim()
                        if (val && !isHeaderOrFooterText(val) && isNaN(Number(val)) && val.length > 1) {
                            nama = val
                            break
                        }
                    }
                }
                nama = cleanItemName(nama)
                if (!nama || isHeaderOrFooterText(nama)) continue

                if (kategoriColIdx !== -1 && rowArr[kategoriColIdx]) {
                    const catVal = String(rowArr[kategoriColIdx]).trim()
                    if (catVal && !isHeaderOrFooterText(catVal)) kategori = catVal
                }
                if (kondisiColIdx !== -1 && rowArr[kondisiColIdx]) {
                    const konVal = String(rowArr[kondisiColIdx]).trim()
                    if (konVal && !isHeaderOrFooterText(konVal)) kondisiStr = konVal
                } else {
                    rowArr.forEach((cellVal) => {
                        const s = String(cellVal || '').toLowerCase()
                        if (s.includes('baik') || s.includes('rusak') || s.includes('perbaikan') || s.includes('hilang')) {
                            kondisiStr = String(cellVal)
                        }
                    })
                }
                if (jumlahColIdx !== -1 && rowArr[jumlahColIdx] !== undefined) {
                    const parsedNum = parseInt(String(rowArr[jumlahColIdx]))
                    if (!isNaN(parsedNum) && parsedNum > 0) jumlah = parsedNum
                } else {
                    rowArr.forEach((cellVal, cIdx) => {
                        if (cIdx !== namaColIdx && cIdx !== kategoriColIdx && cIdx !== snColIdx) {
                            const num = parseInt(String(cellVal))
                            if (!isNaN(num) && num > 0 && num < 1000) jumlah = num
                        }
                    })
                }
                if (snColIdx !== -1 && rowArr[snColIdx]) {
                    serialNumber = String(rowArr[snColIdx]).trim()
                }
                if (lokasiColIdx !== -1 && rowArr[lokasiColIdx]) {
                    lokasiPenyimpanan = String(rowArr[lokasiColIdx]).trim()
                }
                if (ketColIdx !== -1 && rowArr[ketColIdx]) {
                    keterangan = String(rowArr[ketColIdx]).trim()
                }

                extracted.push({
                    nama,
                    kategori: kategori || sheetDefaultCategory,
                    kondisi: parseKondisi(kondisiStr),
                    jumlah: jumlah || 1,
                    serial_number: serialNumber,
                    lokasi_penyimpanan: lokasiPenyimpanan,
                    keterangan,
                })
            }
        })
    } else if (filename.endsWith('.docx') || filename.endsWith('.doc')) {
        const arrayBuffer = await file.arrayBuffer()
        const { default: mammoth } = await import('mammoth')
        const htmlResult = await mammoth.convertToHtml({ arrayBuffer })
        const textResult = await mammoth.extractRawText({ arrayBuffer })

        const doc = new DOMParser().parseFromString(htmlResult.value, 'text/html')
        const tables = doc.querySelectorAll('table')

        if (tables.length > 0) {
            tables.forEach((table) => {
                const trs = Array.from(table.querySelectorAll('tr'))
                let headerRowIndex = -1
                let namaColIdx = -1
                let kategoriColIdx = -1
                let kondisiColIdx = -1
                let jumlahColIdx = -1
                let snColIdx = -1
                let lokasiColIdx = -1
                let ketColIdx = -1

                trs.forEach((tr, rIdx) => {
                    const cells = Array.from(tr.querySelectorAll('th, td')).map((cell) => cell.textContent?.trim() || '')
                    const cellTextLower = cells.map((c) => c.toLowerCase())

                    if (headerRowIndex === -1 && cells.some((c) => c.toLowerCase().includes('nama') || c.toLowerCase().includes('alat') || c.toLowerCase().includes('barang'))) {
                        headerRowIndex = rIdx
                        cellTextLower.forEach((h, cIdx) => {
                            if (namaColIdx === -1 &&
                                (h.includes('nama') || h.includes('barang') || h.includes('item') || h.includes('peralatan') || h === 'alat') &&
                                !h.includes('kategori') && !h.includes('kondisi') && !h.includes('jumlah')) {
                                namaColIdx = cIdx
                            } else if (kategoriColIdx === -1 && h.includes('kategori')) {
                                kategoriColIdx = cIdx
                            } else if (kondisiColIdx === -1 && (h.includes('kondisi') || h.includes('status'))) {
                                kondisiColIdx = cIdx
                            } else if (jumlahColIdx === -1 && (h.includes('jumlah') || h.includes('qty') || h.includes('stok'))) {
                                jumlahColIdx = cIdx
                            } else if (snColIdx === -1 && (h.includes('serial') || h === 'sn')) {
                                snColIdx = cIdx
                            } else if (lokasiColIdx === -1 && (h.includes('lokasi') || h.includes('rak') || h.includes('lemari'))) {
                                lokasiColIdx = cIdx
                            } else if (ketColIdx === -1 && (h.includes('keterangan') || h.includes('catatan') || h === 'ket')) {
                                ketColIdx = cIdx
                            }
                        })
                        return
                    }

                    if (headerRowIndex !== -1 && rIdx <= headerRowIndex) return

                    let nama = ''
                    let kategori = defaultCategory
                    let kondisiStr = 'Baik'
                    let jumlah = 1
                    let serialNumber = ''
                    let lokasiPenyimpanan = ''
                    let keterangan = ''

                    if (namaColIdx !== -1 && cells[namaColIdx]) nama = cells[namaColIdx]
                    if (!nama || isHeaderOrFooterText(nama)) {
                        for (let c = 0; c < cells.length; c++) {
                            const val = cells[c]
                            if (val && !isHeaderOrFooterText(val) && isNaN(Number(val))) {
                                nama = val
                                break
                            }
                        }
                    }
                    nama = cleanItemName(nama)
                    if (!nama || isHeaderOrFooterText(nama)) return

                    if (kategoriColIdx !== -1 && cells[kategoriColIdx]) kategori = cells[kategoriColIdx]
                    else if (cells.length >= 2 && cells[1] && isNaN(Number(cells[1]))) kategori = cells[1]
                    if (kondisiColIdx !== -1 && cells[kondisiColIdx]) kondisiStr = cells[kondisiColIdx]
                    if (jumlahColIdx !== -1 && cells[jumlahColIdx]) {
                        const parsedNum = parseInt(cells[jumlahColIdx])
                        if (!isNaN(parsedNum)) jumlah = parsedNum
                    }
                    if (snColIdx !== -1 && cells[snColIdx]) serialNumber = cells[snColIdx]
                    if (lokasiColIdx !== -1 && cells[lokasiColIdx]) lokasiPenyimpanan = cells[lokasiColIdx]
                    if (ketColIdx !== -1 && cells[ketColIdx]) keterangan = cells[ketColIdx]

                    extracted.push({
                        nama,
                        kategori: kategori || defaultCategory,
                        kondisi: parseKondisi(kondisiStr),
                        jumlah: jumlah || 1,
                        serial_number: serialNumber,
                        lokasi_penyimpanan: lokasiPenyimpanan,
                        keterangan,
                    })
                })
            })
        }

        if (extracted.length === 0) {
            const lines = textResult.value.split('\n').map((l) => l.trim()).filter(Boolean)
            lines.forEach((line) => {
                const parts = line.split(/[\t,|;]+/).map((p) => p.trim())
                if (parts.length >= 1 && parts[0]) {
                    const nama = cleanItemName(parts[0])
                    if (nama && !isHeaderOrFooterText(nama)) {
                        extracted.push({
                            nama,
                            kategori: parts[1] || defaultCategory,
                            kondisi: parseKondisi(parts[2] || 'Baik'),
                            jumlah: parseInt(parts[3]) || 1,
                            serial_number: '',
                            lokasi_penyimpanan: parts[5] || '',
                            keterangan: parts[4] || '',
                        })
                    }
                }
            })
        }
    }

    return extracted
}

export async function parseTarifFile(file: File): Promise<ParsedTarifItem[]> {
    const sheets = await readSpreadsheet(file)
    const sheet = sheets.find(({ name }) => name === 'Tarif Harga') || sheets[0]
    if (!sheet) return []
    const headerIdx = sheet.rows.findIndex((row) =>
        row.some((c) => ['nama alat', 'nama_alat', 'nama', 'barang'].includes(String(c || '').trim().toLowerCase()))
    )
    const idx = headerIdx >= 0 ? headerIdx : 0
    const headers = sheet.rows[idx]?.map((header) => header.trim()) || []
    return sheet.rows.slice(idx + 1)
        .map((row) => {
            const record = Object.fromEntries(headers.map((header, index) => [header, row[index] || '']))
            const namaAlat = String(record['Nama Alat'] || record['nama_alat'] || record['Nama'] || record['Barang'] || '').trim()
            if (!namaAlat) return null
            const kategori = record['Kategori'] || record['kategori']
            return {
                namaAlat,
                kategori: String(kategori).toLowerCase().includes('paket') ? ('Paket Santri' as const) : ('Umum' as const),
                jumlah: Math.max(1, Number(record['Jumlah Unit'] || record['Jumlah'] || record['jumlah']) || 1),
                harga: Math.max(0, Number(record['Harga Sewa (Rp)'] || record['Harga Sewa'] || record['Harga'] || record['harga']) || 0),
            }
        })
        .filter((x): x is ParsedTarifItem => x !== null)
}
