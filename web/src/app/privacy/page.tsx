import type { Metadata } from "next";

export const metadata: Metadata = { title: "Privacy | GradRise", alternates: { canonical: "/privacy" } };

const UPDATED = "November 12, 2026";

export default function Privacy() {
  return (
    <article className="legal mx-auto max-w-[680px] py-6">
      <h1>Privacy</h1>
      <p className="text-muted">Last updated {UPDATED}</p>

      <p>GradRise helps students find internships and entry-level jobs. This page says what we keep about you, why, and how to get it deleted. The short version: we keep as little as we can, we never sell it, and most of it never leaves your browser.</p>

      <h2>What stays in your browser</h2>
      <p>Your resume file is read inside your browser and never uploaded. If you don&apos;t sign in, its text stays in your browser too. Your profile, saved searches, and tracker are stored in your browser too, so GradRise works without an account. Without an account we still count what you do in the app (pages and jobs opened, roles saved) under a random ID that isn&apos;t tied to your name or email. Feedback you send from the feedback page is kept the same way, so we can read it and fix things.</p>

      <h2>What we store if you sign in</h2>
      <ul>
        <li>Your email address, so you can sign in and so we can send alerts you turn on.</li>
        <li>Your profile, saved searches, saved roles, and tracker, so they sync across your devices.</li>
        <li>The text of your resume (not the file), so the grader and your fit scores work on every device. Only you can read it, and &quot;Remove my resume&quot; on the Resume page deletes it from your account.</li>
        <li>A private calendar link token, if you subscribe to your deadlines in a calendar app.</li>
        <li>If you turn on notifications, the address your browser gives us for sending them to that device.</li>
        <li>What you do in the app (which jobs you open, save, and apply to, and which days you visit), so we can see what&apos;s working and fix what isn&apos;t. It&apos;s never sold or shared with advertisers.</li>
      </ul>
      <p>This is stored with Supabase, our database host. We do not store your resume file.</p>

      <h2>Google and Microsoft account access</h2>
      <p>If you choose to connect Gmail, Google Calendar, Outlook, or Outlook Calendar, GradRise asks only for the access the feature needs. These connections run in your browser: your emails and calendar go from Google or Microsoft straight to your screen, not through our servers.</p>
      <ul>
        <li><strong>Gmail or Outlook mail (read only):</strong> to find emails about your applications, like interview invites and decisions, and update your tracker. We open only messages that match job-application patterns, keep only the fact we found (company, status, date, interview time), and do not store message bodies.</li>
        <li><strong>Google or Outlook Calendar:</strong> to see when you are busy (not what your events are) so we can suggest free time, and to add events you choose to add.</li>
          <li><strong>A private calendar link (optional, any calendar):</strong> if you paste one, we read only start and end times so GradRise and work blocks stay off your busy times. Event names, places and notes are dropped the moment the file is read. Unlink it any time on the Calendar page.</li>
      </ul>
      <p>GradRise&apos;s use and transfer of information received from Google APIs adheres to the <a href="https://developers.google.com/terms/api-services-user-data-policy">Google API Services User Data Policy</a>, including the Limited Use requirements. We do not use Google data for ads, do not sell it, do not let people read it except to fix a problem you ask us to fix, and do not use it to train AI models. Microsoft data is handled the same way. You can disconnect at any time in your Google or Microsoft account settings.</p>

      <h2>Staying connected</h2>
      <p>So you don&apos;t have to reconnect every hour, we save the long-lived connection token Google or Microsoft gives us when you connect. It can only be used to read recruiting emails and your busy times as described above. Disconnect any time from your tracker, or in your Google or Microsoft account, and it&apos;s deleted.</p>

      <h2>Forwarded emails</h2>
      <p>If you forward emails to your private GradRise address, we hold each one only until your next visit, when it&apos;s read in your browser, turned into tracker updates, and deleted. Anything not picked up is deleted after 14 days.</p>

      <h2>Job data</h2>
      <p>Job listings come from employers&apos; own public career pages and public job board feeds. We do not collect data from LinkedIn or Indeed.</p>

      <h2>Analytics</h2>
      <p>We may count page views in aggregate to see which parts of the site get used. We do not use ad trackers and do not sell or share personal data with advertisers.</p>

      <h2>Who we share with</h2>
      <p>Only the services that run GradRise: Vercel (hosting), Supabase (accounts and sync), and an email provider (sign-in and alert emails). Each one handles data only to provide that service. We share data with anyone else only if the law requires it.</p>

      <h2>Deleting your data</h2>
      <p>Sign out and clear your browser data to remove everything stored locally. To delete your account and everything synced to it, email <a href="mailto:hello@gradrise.app">hello@gradrise.app</a> from the address you signed in with, and we will delete it within 30 days.</p>

      <h2>Students under 16</h2>
      <p>GradRise is built for college students and recent graduates and is not meant for children under 16.</p>

      <h2>Changes</h2>
      <p>If this policy changes in a way that matters, we will update the date above and tell signed-in users by email.</p>

      <h2>Contact</h2>
      <p><a href="mailto:hello@gradrise.app">hello@gradrise.app</a></p>
    </article>
  );
}
