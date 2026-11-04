import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const page = readFileSync(new URL('../src/app/dashboard/admin/izin/page.tsx', import.meta.url), 'utf8')

test('admin izin monitor follows the izin API contract', () => {
    assert.match(page, /useApi(?:<.*>)?\('\/izin\?mode=management'/)
    assert.match(page, /accessorKey: 'jam_keluar'/)
    assert.match(page, /row\.original\.jam_keluar/)
    assert.match(page, /row\.original\.estimasi_kembali/)

    for (const unsupportedField of ['tanggal', 'jam_mulai', 'jam_selesai']) {
        assert.doesNotMatch(page, new RegExp(`row\\.original\\.${unsupportedField}\\b`))
    }

    assert.match(page, /pending: \{/)
    assert.match(page, /approved: \{/)
    assert.match(page, /rejected: \{/)
    assert.doesNotMatch(page, /approved_staf/)
})
