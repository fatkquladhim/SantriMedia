import { redirect } from 'next/navigation'

export default function LegacyAdminAiRedirect() {
    redirect('/dashboard/ai')
}
