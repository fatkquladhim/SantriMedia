import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const approvalPage = readFileSync(
    new URL('../src/app/dashboard/approval/izin/page.tsx', import.meta.url),
    'utf8'
)
const sidebar = readFileSync(
    new URL('../src/config/sidebarMenu.ts', import.meta.url),
    'utf8'
)

test('izin approval UI matches the backend authorization contract', () => {
    assert.match(approvalPage, /user\?\.baseRole === 'admin'/)
    assert.match(approvalPage, /hasPermission\('staf_kantor'\)/)
    assert.doesNotMatch(approvalPage, /kepala_asrama|isKamar/)

    const approvalMenuItem = sidebar.match(/id: 'approval-izin',([\s\S]*?)\n            },/)
    assert.ok(approvalMenuItem, 'sidebar must contain the izin approval menu item')
    assert.match(approvalMenuItem[1], /permissions: \['staf_kantor'\]/)
    assert.doesNotMatch(approvalMenuItem[1], /roles:/)
})
