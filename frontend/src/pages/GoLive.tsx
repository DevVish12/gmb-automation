import { Link } from 'react-router-dom'
import { Alert, PageHeader } from '../components/shared'

/**
 * Go Live checklist (Phase 3, was GoLive.jsx) — rewritten in plain,
 * simple Hinglish. Same 6 real steps, nothing dropped, nothing invented.
 *
 * Two sections: "Admin ka kaam (tum)" — the operator does the setup,
 * Google connect, audit, keywords, posts, reviews and reports; and
 * "Owner ka kaam (client)" — the business owner never logs in to the
 * tool and only does 3 things. The dry-run lock is removed by a code
 * change from the developer — there is no switch and no button for it.
 */

function ExtLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer">
      {children} ↗
    </a>
  )
}

function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <section className="flex gap-3">
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-bold text-white">
        {n}
      </span>
      <div className="min-w-0 flex-1">
        <h4 className="mb-1.5 text-sm font-semibold">{title}</h4>
        <div className="space-y-1.5 text-sm text-ink-2">{children}</div>
      </div>
    </section>
  )
}

const LINKS = {
  gbp: 'https://business.google.com',
  cloudCredentials: 'https://console.cloud.google.com/apis/credentials?project=gmb-automation-516616',
  cloudConsent: 'https://console.cloud.google.com/apis/credentials/consent?project=gmb-automation-516616',
  cloudHome: 'https://console.cloud.google.com',
  prereqs: 'https://developers.google.com/my-business/content/prereqs#request-access',
  faq: 'https://developers.google.com/my-business/content/faq',
  tool: 'https://gmb-demo.duckdns.org',
} as const

export default function GoLive() {
  return (
    <>
      <PageHeader
        title="Go Live — simple checklist"
        subtitle="Live jaane se pehle ye saare steps karne hain, ek ke baad ek. Dry-run abhi ON hai aur locked hai — jab tak ye checklist poora nahi hota, Google par kuch publish nahi hoga."
      />

      <Alert kind="warn">
        Dry-run ON hai, to tool Google par kuch bhi publish nahi karega — na post, na review reply, na media.
        Ye safety lock hai, koi bug nahi. Ise bypass karne ki koshish mat karo.
      </Alert>

      <div className="card">
        <h3>Zaroori links — ek click me kholo</h3>
        <ul className="list-disc space-y-1 pl-5 text-sm">
          <li>
            Google Business Profile (posts, reviews check karne ke liye):{' '}
            <ExtLink href={LINKS.gbp}>business.google.com</ExtLink>
          </li>
          <li>
            Google Cloud Console — project gmb-automation-516616 (OAuth client + test users):{' '}
            <ExtLink href={LINKS.cloudCredentials}>Cloud Console — Credentials</ExtLink>
            {' · '}
            <ExtLink href={LINKS.cloudConsent}>Consent screen</ExtLink>
            {' · agar project link khule nahi, to '}
            <ExtLink href={LINKS.cloudHome}>console.cloud.google.com</ExtLink>
          </li>
          <li>
            GBP API access — form bharne se pehle kya chahiye + form:{' '}
            <ExtLink href={LINKS.prereqs}>Prerequisites &amp; access form</ExtLink>
          </li>
          <li>
            GBP API FAQ (sawaal-jawaab): <ExtLink href={LINKS.faq}>API FAQ</ExtLink>
          </li>
          <li>
            Ye tool: <ExtLink href={LINKS.tool}>gmb-demo.duckdns.org</ExtLink>
          </li>
        </ul>
      </div>

      <div className="card">
        <h3>OAuth app status — abhi ka haal (2026-12-03, verified)</h3>
        <ul className="list-disc space-y-1 pl-5 text-sm">
          <li>
            <strong>App published — In production.</strong> Koi bhi Google account connect kar sakta hai; test users
            ki zaroorat nahi hai.
          </li>
          <li>
            <strong>Scope verification: NOT required.</strong> Google ne confirm kiya — <code>business.manage</code>{' '}
            non-sensitive scope hai, isliye koi scope verification, demo video ya review nahi chahiye.
          </li>
          <li>
            <strong>Branding: verified + published.</strong> App naam (GMB Automation) + logo consent screen par
            dikhte hain. Domain ownership Search Console se verify hai (TXT record DuckDNS par hai — use hatana mat).
          </li>
          <li>
            <strong>Baaki hai: GBP Basic Access</strong> (neeche Step 3) — uske bina API quota zero hai aur live calls
            fail hongi.
          </li>
        </ul>
      </div>

      <div className="card">
        <h3>
          Admin ka kaam (tum)
          <span className="sub">Setup, Google connect, audit, keywords, posts, reviews, reports — sab tum karoge.</span>
        </h3>
        <div className="space-y-5">
          <Step n={1} title="Google Cloud project taiyaar karo">
            <ul className="list-disc space-y-1 pl-5">
              <li>Google Cloud project banao, aur uska project NUMBER note karo. (Dashboard → Project Info — NUMBER chahiye, ID nahi.)</li>
              <li>
                Ye 4 APIs on karo: My Business Account Management, My Business Business Information, Business Profile
                Performance, My Business Notifications. (Posts, reviews aur media wali purani v4 API Basic Access milte hi
                apne aap aa jaati hai.)
              </li>
              <li>
                OAuth client ID banao — type: Web application. Redirect URI bilkul ye daalo:{' '}
                <code className="break-all">https://gmb-demo.duckdns.org/oauth/callback</code>
              </li>
            </ul>
            <p>
              Link: <ExtLink href={LINKS.cloudCredentials}>Cloud Console — Credentials</ExtLink>
            </p>
          </Step>
          <Step n={2} title="OAuth app — pehle test users, phir publish">
            <p>
              ✅ <strong>Ho gaya:</strong> app publish ho chuka hai (In production) aur branding verified hai — test
              users ki zaroorat nahi. Neeche steps reference ke liye hain, dobara karne ki zaroorat nahi.
            </p>
            <ul className="list-disc space-y-1 pl-5">
              <li>
                Jab tak app Testing mode me hai, sirf wahi log connect kar sakte hain jinki email test users me add hai.
                Profile owner ki Google email yahan add karo: Audience → Test users.
              </li>
              <li>
                Owner-present connect: owner test user hai, tum apne super-admin login se connect karo, owner popup me apna
                account chune aur Allow kare. Connect ke liye Manager invite ki zaroorat nahi hai.
              </li>
              <li>Jab ready ho, OAuth app ko publish kar do — publish karne se test-user limit khatam ho jaati hai.</li>
            </ul>
            <p>
              Link: <ExtLink href={LINKS.cloudConsent}>Cloud Console — Consent screen (Test users)</ExtLink>
            </p>
          </Step>
          <Step n={3} title="Basic Access ke liye dobara apply karo">
            <ul className="list-disc space-y-1 pl-5">
              <li>Qualifying client: TBM (The Branding Media) — form me isi ka profile likha hai.</li>
              <li>
                Us profile ko verify hoke active hue 60+ din ho chuke hone chahiye, uski live business website honi chahiye,
                aur saare fields bhare hue hone chahiye.
              </li>
              <li>
                Client tumhare Google account ko us profile par Manager banaye. Invite accept hone aur role dikhne tak wait karo.
              </li>
              <li>
                Form TUM (agency) bharoge, apne Cloud project number ke saath — client form nahi bharega. Poora checklist
                repo me hai: <code>docs/gbp-reapplication-checklist.md</code>
              </li>
              <li>
                Approval me aam taur par kuch din se ~2 hafte lagte hain. Jab tak approval nahi milta, API quota zero rehta
                hai, isliye har live call fail hogi — ye normal hai, error nahi.
              </li>
            </ul>
            <p>
              Links: <ExtLink href={LINKS.prereqs}>Prerequisites &amp; access form</ExtLink>
              {' · '}
              <ExtLink href={LINKS.faq}>API FAQ</ExtLink>
            </p>
          </Step>
          <Step n={4} title="Approval Cloud Console me check karo">
            <p>
              Cloud Console → APIs &amp; Services → Quotas me dekho. Approval se pehle quota zero hota hai aur live calls
              fail hoti hain. Approval ke baad quota dikhne lagta hai aur live calls kaam karne lagti hain. Quota dikhe bina
              aage mat badho.
            </p>
            <p>
              Link: <ExtLink href={LINKS.cloudHome}>Google Cloud Console</ExtLink>
            </p>
          </Step>
          <Step n={5} title="Pehla live test — sirf ek client">
            <ul className="list-disc space-y-1 pl-5">
              <li>Client ko connect karo (step 2 wala owner-present connect) aur Clients page par green “Connected” check karo.</li>
              <li>Ek Audit chalao, 2–4 keywords add karo, ek Calendar banao, ek draft approve karo.</li>
              <li>
                Client ka auto-publish OFF rakho. Sirf ek approved post publish karo, phir business.google.com par jaake
                check karo — post wahan sach me dikhni chahiye.
              </li>
              <li>Ek review reply bhi waise hi test karo, aur Reports me check karo ki numbers Google se aa rahe hain.</li>
              <li>
                Teeno test pass hon (post + reply + numbers) tabhi agle client par jao. Sab clients ko ek saath live mat karo.
              </li>
            </ul>
            <p>
              Links: <ExtLink href={LINKS.tool}>Ye tool</ExtLink>
              {' · '}
              <ExtLink href={LINKS.gbp}>business.google.com</ExtLink>
            </p>
          </Step>
          <Step n={6} title="Sirf tabhi — lock hatao">
            <p>
              Jab upar ke saare steps done hon, tab developer code change karke dry-run lock hatata hai. Settings me iska
              koi switch nahi hai.
            </p>
            <p>
              Tab tak dry-run ON rehta hai aur tool manual mode me kaam karta hai: drafts, approvals, reports — publish
              manually business.google.com par karo.
            </p>
            <p>
              Link: <ExtLink href={LINKS.gbp}>business.google.com</ExtLink>
            </p>
          </Step>
        </div>
      </div>

      <div className="card">
        <h3>
          Owner ka kaam (client)
          <span className="sub">Business owner ko tool me login NAHI karna hai. Uska koi setup nahi hai.</span>
        </h3>
        <p className="text-sm">Client ko sirf 3 cheezein karni hain:</p>
        <ol className="list-decimal space-y-1 pl-5 text-sm">
          <li>
            Tumhe (operator ko) apne Google Business Profile par Manager banao — ya connect ke time saath baitho
            (owner-present connect).
          </li>
          <li>Apne business ki details share karo — naam, address, website, services, photos.</li>
          <li>Post publish hone se pehle approve karo.</li>
        </ol>
        <p className="mt-3 text-sm">
          Bas. Baaki sab — audit, keywords, posts, reviews, reports — admin ka kaam hai.
        </p>
      </div>

      <div className="grid cols-2">
        <div className="card">
          <h3>Kya karna hai</h3>
          <ul className="list-disc space-y-1 pl-5 text-sm">
            <li>Har jagah ek hi Google account use karo.</li>
            <li>Manager role dikhne ke baad hi Basic Access ke liye apply karo.</li>
            <li>Quota dikhne ke baad hi aage badho.</li>
            <li>Pehla live test sirf ek client par karo.</li>
            <li>Post, reply aur numbers — teeno check karo, phir agle client par jao.</li>
          </ul>
        </div>
        <div className="card">
          <h3>Kya NAHI karna hai</h3>
          <ul className="list-disc space-y-1 pl-5 text-sm">
            <li>Dry-run OFF mat karo — ye locked ON hai.</li>
            <li>Client ki approval ke bina kuch bhi publish mat karo.</li>
            <li>Manager role active hone se pehle Basic Access ke liye apply mat karo.</li>
            <li>Form me apni portfolio ya consultant site mat daalo — client ki real website use karo.</li>
            <li>Galat Google account se connect mat karo — har jagah same account use karo.</li>
          </ul>
        </div>
      </div>

      <div className="card">
        <h3>Lock kaise hatega?</h3>
        <p className="text-sm">
          Ye lock koi button nahi hai. Jab checklist poora ho jaye, developer code change karke dry-run lock hatata hai.
          Owner is lock ko click karke nahi hata sakta — uske paas tool ka login hi nahi hai.
        </p>
        <p className="mt-3 text-sm">
          <Link to="/help">Help &amp; Setup →</Link> · <Link to="/settings">Settings →</Link>
        </p>
      </div>
    </>
  )
}
