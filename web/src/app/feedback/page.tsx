import type { Metadata } from "next";
import FeedbackForm from "./FeedbackForm";

export const metadata: Metadata = { title: "Feedback | GradRise", alternates: { canonical: "/feedback" }, robots: { index: false } };

export default function Feedback() {
  return (
    <div className="mx-auto max-w-[560px] py-4">
      <h1>Tell me what you think</h1>
      <p className="mt-2 text-[16px] text-muted">I&apos;m a UO student building GradRise, and I read every one of these. Thirty seconds is plenty.</p>
      <FeedbackForm />
    </div>
  );
}
