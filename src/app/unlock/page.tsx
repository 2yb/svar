import type { Metadata } from "next";
import { Suspense } from "react";
import { LockKeyhole, ShieldCheck } from "lucide-react";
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
      <section className="unlock-card" aria-labelledby="unlock-title">
        <header className="unlock-card-top">
          <div className="unlock-brand-mark" aria-hidden="true">
            <LockKeyhole size={21} strokeWidth={2.2} />
          </div>
          <div className="unlock-brand-copy">
            <div className="unlock-brand">SVAR</div>
            <p className="unlock-eyebrow">घर बनाने का पूरा हिसाब</p>
          </div>
          <span className="unlock-access-tag">
            <ShieldCheck aria-hidden="true" size={15} />
            Private access
          </span>
        </header>
        <div className="unlock-intro">
          <h1 id="unlock-title">अपना PIN दर्ज करें</h1>
          <p className="unlock-description">
            इस साझा प्रोजेक्ट को खोलने के लिए अपना छह अंकों का PIN डालें।
          </p>
        </div>
        <Suspense fallback={<p role="status">तैयार हो रहा है…</p>}>
          <UnlockFormSection />
        </Suspense>
        <p className="unlock-footnote">
          <span className="unlock-footnote-dot" aria-hidden="true" />
          Shared family workspace
        </p>
      </section>
    </main>
  );
}

async function UnlockFormSection() {
  await cookies();
  return <UnlockForm configured={isSharedPasswordAuthConfigured()} />;
}
