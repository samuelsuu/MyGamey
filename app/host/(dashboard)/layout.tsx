import { HostShell } from "@/features/host/host-shell";
import { requireStaffPage } from "@/services/auth-service";

export default async function HostDashboardLayout({ children }: LayoutProps<"/host">) {
  const staff = await requireStaffPage("/host");
  return <HostShell staff={staff}>{children}</HostShell>;
}
