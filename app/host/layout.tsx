import { requireStaffPage } from "@/services/auth-service";

/** Every /host route requires a staff role (host, admin or super admin). */
export default async function HostRootLayout({ children }: LayoutProps<"/host">) {
  await requireStaffPage("/host");
  return <>{children}</>;
}
