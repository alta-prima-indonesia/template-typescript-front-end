import { redirect } from 'next/navigation'

import { DASHBOARD_PATH } from '@/lib/auth/routes'

// Protected by Proxy (guests go to /sign-in); signed-in users have no page here and land on the dashboard
export default function HomePage(): never {
	redirect(DASHBOARD_PATH)
}
