import type { Metadata, Viewport } from "next"

export const viewport: Viewport = {
  themeColor: "#fafafa",
}

export const metadata: Metadata = {
  title: "Founders Wing — Admin",
  description: "Internal admin dashboard",
  robots: { index: false, follow: false },
  // Own installable app identity: installing from /admin gives an "FW Admin" app.
  manifest: "/admin-manifest.webmanifest",
  icons: {
    apple: "/icons/admin-icon-180.png",
  },
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>
}
