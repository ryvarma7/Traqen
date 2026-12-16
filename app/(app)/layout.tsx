import { PageTransition } from "@/components/shell/page-transition";

/**
 * Authenticated app shell. Mounted once per visit to the app so the sidebar,
 * mobile bars and NavLoader persist across navigations; only the route content
 * inside PageTransition animates, handed off by each page's RouteView.
 */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return <PageTransition>{children}</PageTransition>;
}
