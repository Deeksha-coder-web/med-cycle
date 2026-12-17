import Link from "next/link";
import { WifiOff } from "lucide-react";

export const metadata = { title: "Offline · MedCycle" };

/** Shown by the service worker when a screen that was never opened is requested without internet. */
export default function OfflinePage() {
  return (
    <div className="mx-auto max-w-md space-y-4 py-16 text-center">
      <WifiOff size={40} aria-hidden className="mx-auto text-slate-500" />
      <h1 className="text-2xl font-semibold">You&apos;re offline</h1>
      <p className="text-slate-600">
        This screen hasn&apos;t been saved on your phone yet. Your medicines, doses and reminders are stored on the
        device and still work.
      </p>
      <p>
        <Link href="/" className="font-medium text-teal-700 underline">
          Go to Home
        </Link>
      </p>
    </div>
  );
}
