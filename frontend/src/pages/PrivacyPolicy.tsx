import { PublicPage } from '../components/PublicPage'

/**
 * Privacy Policy — public page, no login needed. Plain, honest English;
 * only what the tool actually does. No invented claims.
 */
export default function PrivacyPolicy() {
  return (
    <PublicPage title="Privacy Policy" updated="3 December 2026">
      <p>
        GMB Automation is a tool for local SEO consultants and agencies to manage Google Business
        Profiles for their clients. This page explains what data the tool collects and how it is
        used.
      </p>

      <h3>What we collect</h3>
      <ul>
        <li>
          <strong>Google account information.</strong> When you connect a Business Profile, Google
          shares your account details and the profile&apos;s data — business name, address,
          categories, reviews, posts, photos and performance numbers — through Google&apos;s
          official Business Profile APIs. The tool only accesses the profiles you connect.
        </li>
        <li>
          <strong>Operator accounts.</strong> Your email address and a hashed password. Passwords
          are never stored in plain text. Optional Google sign-in uses your Google account.
        </li>
        <li>
          <strong>Business details you enter.</strong> Client names, services, keywords, draft
          posts, review replies and reports you create in the tool.
        </li>
        <li>
          <strong>Demo data.</strong> The tool ships with one clearly labelled demo business
          (Sharma Dental Clinic, Pune) so new operators can try it. Demo data is dummy data, not
          real customer data.
        </li>
      </ul>

      <h3>How we use your data</h3>
      <p>
        Only to run the tool for your own clients — profile audits, keyword research, content
        planning, review replies and reports. We do not sell your data.
      </p>

      <h3>Who we share it with</h3>
      <p>
        Nobody, except the services the tool itself talks to: Google&apos;s Business Profile APIs
        (to read and manage the profiles you connect) and DataForSEO (only if you configure it in
        Settings, for keyword and competitor lookups). No other third party receives your data.
      </p>

      <h3>Where your data lives</h3>
      <p>
        On the operator&apos;s own server — the server this copy of the tool is installed on. There
        is no central cloud copy.
      </p>

      <h3>Deleting your data</h3>
      <p>
        To request deletion of your operator account or your client data, email{' '}
        <a href="mailto:vishalrajput15817@gmail.com">vishalrajput15817@gmail.com</a>.
      </p>

      <h3>Changes to this policy</h3>
      <p>
        If this policy changes, the updated date at the top of this page changes with it.
      </p>
    </PublicPage>
  )
}
