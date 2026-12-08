import type { Metadata } from "next";
import { Suspense } from "react";
import { isSharedPasswordAuthConfigured } from "@/lib/auth/shared-password";
import { cookies } from "next/headers";
import UnlockForm from "./unlock-form";

export const metadata: Metadata = {
  title: "Unlock SVAR",
  robots: { index: false, follow: false },
};

export default function UnlockPage() {
  return (
    <main className="unlock-page">
      <section className="card unlock-card">
        <div className="unlock-brand" aria-label="SVAR">SVAR</div>
        <p className="unlock-eyebrow">घर बनाने का पूरा हिसाब</p>
        <h1>अपना साझा पासवर्ड दर्ज करें</h1>
        <p className="unlock-description">
          इस परिवार के साझा प्रोजेक्ट को खोलने के लिए पासवर्ड चाहिए।
        </p>
        <Suspense fallback={<p role="status">तैयार हो रहा है…</p>}>
          <UnlockFormSection />
        </Suspense>
        <p className="unlock-footnote">SVAR · Shared family workspace</p>
      </section>
    </main>
  );
}

async function UnlockFormSection() {
  await cookies();
  return <UnlockForm configured={isSharedPasswordAuthConfigured()} />;
}
