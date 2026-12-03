import { PublicPage } from '../components/PublicPage'

/**
 * Terms of Service — public page, no login needed. Plain, honest English;
 * only what the tool actually does. No invented claims.
 */
export default function Terms() {
  return (
    <PublicPage title="Terms of Service" updated="3 December 2026">
      <p>
        These terms cover your use of GMB Automation, a tool for managing Google Business Profiles
        for your clients.
      </p>

      <h3>The tool</h3>
      <p>
        The tool is provided &quot;as is&quot;, without warranties of any kind. You use it at your
        own risk.
      </p>

      <h3>Dry-run mode</h3>
      <p>
        By default the tool runs in dry-run mode. Nothing is published to Google until the live
        setup is complete — Google API access approval and the operator&apos;s own go-ahead.
        Drafts, calendars and reports work in dry-run mode; publishing does not.
      </p>

      <h3>Your responsibilities</h3>
      <p>
        Before publishing any post, review reply or profile change, you must have your
        client&apos;s approval. You are responsible for the accuracy of the content you publish and
        for following Google&apos;s Business Profile policies.
      </p>

      <h3>No guarantees</h3>
      <p>
        We do not guarantee Google API approvals, API quotas, search rankings, or any business
        results from using the tool. Google may change its APIs or policies at any time.
      </p>

      <h3>Your account</h3>
      <p>
        Operator accounts are for the people you authorise. Keep your password safe; you are
        responsible for activity under your account.
      </p>

      <h3>Changes to these terms</h3>
      <p>
        These terms may change; when they do, the updated date at the top of this page changes
        with them.
      </p>
    </PublicPage>
  )
}
