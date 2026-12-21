import { Nav } from "@/components/Nav";
import { RefreshOnReturn } from "@/components/RefreshOnReturn";
import { ToastProvider } from "@/components/Toast";
import { GuidedTour } from "@/components/GuidedTour";
import { TourSpotlight } from "@/components/TourSpotlight";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <ToastProvider>
      <RefreshOnReturn />
      <Nav />
      <TourSpotlight />
      <GuidedTour />
      <main className="mx-auto w-full max-w-3xl px-4 pt-6 pb-28 md:pb-12">{children}</main>
    </ToastProvider>
  );
}
