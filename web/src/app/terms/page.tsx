import type { Metadata } from "next";

export const metadata: Metadata = { title: "Terms | GradRise", alternates: { canonical: "/terms" } };

const UPDATED = "November 12, 2026";

export default function Terms() {
  return (
    <article className="legal mx-auto max-w-[680px] py-6">
      <h1>Terms of use</h1>
      <p className="text-muted">Last updated {UPDATED}</p>

      <p>By using GradRise you agree to these terms. If you do not agree, please do not use the site.</p>

      <h2>What GradRise is</h2>
      <p>GradRise collects job listings from employers&apos; public career pages and helps you search, sort, and track them. We are not an employer or a recruiter, and we do not take part in hiring decisions.</p>

      <h2>Listings can be wrong</h2>
      <p>We refresh listings several times a day, but a role can close, change, or contain errors before we catch it. Fit scores, &quot;gettable&quot; labels, pay, and deadlines are estimates. Always check the details on the employer&apos;s own page before you apply.</p>

      <h2>Your account</h2>
      <p>Keep your sign-in secure. You are responsible for what happens under your account. You can stop using GradRise and ask us to delete your account at any time.</p>

      <h2>Fair use</h2>
      <p>Do not scrape GradRise, overload it, try to break into it, or use it to send spam. We may suspend accounts that do.</p>

      <h2>Employers&apos; content</h2>
      <p>Job titles, descriptions, and company names belong to the employers that posted them. Links take you to their sites, which have their own terms.</p>

      <h2>No guarantee</h2>
      <p>GradRise is provided as is, without warranties of any kind. We do not guarantee that you will get an interview or a job. To the extent the law allows, we are not liable for indirect or consequential losses from using the site.</p>

      <h2>Changes</h2>
      <p>We may update these terms. If a change matters, we will update the date above and tell signed-in users by email.</p>

      <h2>Contact</h2>
      <p><a href="mailto:hello@gradrise.app">hello@gradrise.app</a></p>
    </article>
  );
}
