/**
 * Typed fetch wrapper for the Flask JSON API (same origin, /api/*).
 *
 * This is the typed replacement for the old `api.js`. The shell and all
 * TypeScript pages use this client; the old `api.js` was deleted in
 * Phase 3 Group E once the last .jsx page was migrated.
 *
 * Behaviour preserved from api.js:
 * - every non-auth request carries `?mode=live|demo` so the backend filters
 *   demo data correctly; mode lives in localStorage under `gmb-mode`.
 * - a non-2xx response, or a JSON body with `ok: false`, throws an Error
 *   with the backend's `error`/`message` text.
 */

export type ViewMode = 'live' | 'demo'

const MODE_KEY = 'gmb-mode'

export function getMode(): ViewMode {
  return (localStorage.getItem(MODE_KEY) as ViewMode) || 'live'
}

/** Switch view mode and reload, so every page re-fetches under the new mode. */
export function setMode(mode: ViewMode): void {
  localStorage.setItem(MODE_KEY, mode)
  window.location.reload()
}

/* ------------------------------------------------------------------ */
/* Response shapes (verified against app.py)                           */
/* ------------------------------------------------------------------ */

export interface Operator {
  id: number
  email: string
  name: string
  role: 'super_admin' | 'operator'
  is_active: number
  created_at: string
}

export interface AuthMeResponse {
  ok: boolean
  authenticated: boolean
  operator: Operator | null
}

export interface StatusResponse {
  ok: boolean
  dry_run: boolean
  /** False when a super admin closed self-registration (invite-only). */
  registration_open?: boolean
  pending?: { posts: number; replies: number; media: number; qa: number }
  pending_total?: number
  task?: string | null
  error?: string | null
  integrations?: { dataforseo: boolean; openai: boolean }
  posting?: Record<string, unknown>
  scheduler?: Record<string, unknown>
}

export interface ClientPending {
  posts: number
  replies: number
  media: number
  qa: number
}

export interface Client {
  slug: string
  name?: string
  business_name?: string
  connected?: boolean
  is_demo?: boolean
  owner_id?: number
  auto_publish?: boolean
  services?: string | string[]
  pending?: ClientPending
  drafts?: number
  scheduled?: number
  [key: string]: unknown
}

export interface ClientsResponse {
  ok: boolean
  clients: Client[]
}

export interface Activity {
  id: number
  client_slug?: string
  status?: string
  activity?: string
  area?: string
  owner?: string
  due_date?: string
  notes?: string
  keyword?: string
  topic?: string
  copy_text?: string
  creative?: string
  qa_approval?: string
  published?: string
  proof?: string
  [key: string]: unknown
}

/** Per-client summary — the 12 tracked items from PDF Section 8. */
export interface ClientSummary {
  posts_published: number
  keywords_targeted: number
  services_updated: number
  categories_updated: number
  reviews_received: number
  reviews_replied: number
  images_uploaded: number
  videos_uploaded: number
  offers_published: number
  profile_changes: number
  issues_identified: number
  pending_approvals: number
  [key: string]: unknown
}

export interface SummaryResponse {
  ok: boolean
  summary: ClientSummary
  labels: { key: string; label: string }[]
  /** Where each number comes from (e.g. "Keywords table") — so the
   * summary reconciles with the visible rows. */
  sources?: Record<string, string>
}

export interface TrackerResponse {
  ok: boolean
  activities: Activity[]
  statuses: string[]
}

/** One pipeline stage, derived from real work (see gmb/workflow.py). */
export interface PipelineStage {
  key: string
  title: string
  state: 'done' | 'in-progress' | 'not-started' | string
  detail: string
}

export interface PipelineResponse {
  ok: boolean
  stages: PipelineStage[]
  done: number
  total: number
}

/** One tracked competitor (manual entry or DataForSEO lookup). */
export interface CompetitorSnapshot {
  id: number
  competitor_id: number
  review_count?: string
  rating?: string
  recorded_at?: string
  [key: string]: unknown
}

export interface Competitor {
  id: number
  client_slug: string
  name: string
  maps_url?: string
  rating?: string
  review_count?: string
  categories?: string
  posting_freq?: string
  notes?: string
  services?: string
  offers?: string
  post_topics?: string
  review_responses?: string
  photos_videos?: string
  customer_questions?: string
  comp_doing?: string
  client_missing?: string
  improve_test?: string
  snapshots?: CompetitorSnapshot[]
  source?: 'manual' | 'dataforseo' | string
  [key: string]: unknown
}

export interface CompetitorsResponse {
  ok: boolean
  competitors: Competitor[]
  dataforseo_on: boolean
}

export interface DataForSeoCompetitorsResponse {
  ok: boolean
  added: number
}

/** One compiled client report. */
export interface ReportItem {
  id: number
  client_slug: string
  period_start?: string
  period_end?: string
  created_at?: string
  sources_json?: string
  [key: string]: unknown
}

export interface ReportsResponse {
  ok: boolean
  reports: ReportItem[]
  perf_keys: string[]
  act_keys: string[]
}

/** Live 180-day performance totals from Google (read-only). */
export interface PerformanceStats {
  impressions: number
  search_views: number
  maps_views: number
  website_clicks: number
  calls: number
  directions: number
}

export interface PerformanceResponse {
  ok: boolean
  source?: string
  period?: { start: string; end: string }
  days?: number
  stats: PerformanceStats
}

export interface CompileReportResponse {
  ok: boolean
  id: number
}

/** Single-client detail (incl. `connected`, used by Reports). */
export interface ClientDetailResponse {
  ok: boolean
  client: Client
}

/** A draft/approved/scheduled post in the content queue. */
export interface QueuePost {
  id: number
  client_slug: string
  topic: string
  summary?: string
  status: 'draft' | 'approved' | 'scheduled' | 'published' | 'failed' | string
  requires_approval?: number
  stuffing_flag?: number
  post_type?: string
  keyword?: string
  scheduled_date?: string
  cta_url?: string
  topic_type?: string
  cta_type?: string
  intent?: string
  problem?: string
  offer_details?: string
  creative_id?: number
  [key: string]: unknown
}

export interface QueueResponse {
  ok: boolean
  posts: QueuePost[]
}

/** A Google review with its drafted reply state. */
export interface ReviewItem {
  review_name: string
  client_slug: string
  reviewer?: string
  stars?: number
  text?: string
  reply_text?: string
  reply_status?: 'none' | 'draft' | 'sent' | string
  needs_human?: number
  update_time?: string
  create_time?: string
  [key: string]: unknown
}

export interface ReviewsResponse {
  ok: boolean
  reviews: ReviewItem[]
  last_check?: string | null
  /** PDF §2.5 — reply draft ki priority order (backend se, single source). */
  reply_priority?: string[]
}

/** One audit finding: current status → issue → recommended action. */
export interface AuditFinding {
  area: string
  current_status: string
  issue: string
  action: string
  priority: 'High' | 'Medium' | 'Low' | string
  source?: string
}

export interface AuditResult {
  score: number
  grade: string
  total: number
  high: number
  medium: number
  low: number
  findings: AuditFinding[]
  audited_at?: string
  source?: string
}

export interface AuditResponse {
  ok: boolean
  result: AuditResult | null
  /** Tracker me "Audit run" logged hai par stored result nahi (data
      disagreement — Audit page iski jagah saaf notice dikhata hai). */
  audit_run_logged?: boolean
  audit_run_logged_at?: string
  audit_run_logged_text?: string
}

export interface AuditRunResponse {
  ok: boolean
  result: AuditResult
}

export interface AuditPushResponse {
  ok: boolean
  pushed: number
}

/** One keyword with its type and profile mapping. */
export interface Keyword {
  id: number
  client_slug: string
  keyword: string
  ktype: string
  mapped_to?: string
  volume?: string
  [key: string]: unknown
}

export interface KeywordsResponse {
  ok: boolean
  keywords: Keyword[]
  dataforseo_on: boolean
}

export interface DataForSeoResponse {
  ok: boolean
  added: number
}

/** One profile-optimization proposal (category / service / description). */
export interface Optimization {
  id: number
  client_slug: string
  opt_type: 'category' | 'service' | 'description' | string
  item_name: string
  current_value?: string
  proposed_value: string
  keywords?: string
  priority: 'High' | 'Medium' | 'Low' | string
  status: 'proposed' | 'approved' | 'applied' | 'rejected' | string
  notes?: string
  [key: string]: unknown
}

export interface OptimizationsResponse {
  ok: boolean
  optimizations: Optimization[]
  types?: string[]
  statuses?: string[]
}

/** A planned media item (photo/video waiting for approval/publish). */
export interface MediaItem {
  id: number
  client_slug: string
  kind?: string
  note?: string
  caption?: string
  file_url?: string
  status?: 'planned' | 'published' | string
  scheduled_date?: string
  visual_category?: string
  [key: string]: unknown
}

export interface MediaResponse {
  ok: boolean
  items: MediaItem[]
}

/** A creative brief with its QA checklist state. */export interface Creative {
  id: number
  client_slug: string
  topic?: string
  headline?: string
  keyword?: string
  supporting_text?: string
  cta?: string
  brand_notes?: string
  visual_concept?: string
  offer_info?: string
  status?: string
  qa_status?: 'pending' | 'passed' | string
  qa_json?: string
  post_id?: number
  [key: string]: unknown
}

export interface CreativesResponse {
  ok: boolean
  creatives: Creative[]
  qa_items?: [string, string][]
}

/** Super-admin-only registration switch (invite-only). */
export interface RegistrationResponse {
  ok: boolean
  allow_registration: boolean
}

/** One client row on the Settings page (auto-publish + connection state). */
export interface SettingsClient {
  slug: string
  name?: string
  auto_publish?: number | boolean
  connected?: boolean
}

export interface SettingsResponse {
  ok: boolean
  dry_run: boolean
  integrations?: { dataforseo: boolean; openai: boolean }
  clients: SettingsClient[]
}

/** Demo-seed summary returned by POST /demo/seed (see gmb/seed.py). */
export interface DemoSeedResponse {
  ok: boolean
  slug?: string
  name: string
  audit_score?: number
  keywords: number
  queue_drafts: number
  reviews: number
  [key: string]: unknown
}

/** Super-admin-only user list (see public_op in app.py). */
export interface AdminUsersResponse {
  ok: boolean
  users: Operator[]
}

/** One login-history row (super-admin-only). */
export interface LoginHistoryItem {
  id: number
  email: string
  created_at: string
  ip?: string | null
}

export interface AdminLoginsResponse {
  ok: boolean
  logins: LoginHistoryItem[]
}

export interface ToggleUserResponse {
  ok: boolean
  is_active: number
}

/** One planned post slot in the content calendar (month view). */
export interface CalendarSlot {
  week?: number
  date?: string
  scheduled_date?: string
  post_type?: string
  topic?: string
  keyword?: string
  headline?: string
  description_status?: string
  creative_status?: string
  approval_status?: string
  publishing_status?: string
  [key: string]: unknown
}

export interface CalendarResponse {
  ok: boolean
  slots: CalendarSlot[]
  year?: number
  month?: number
}

export interface CalendarGenerateResponse {
  ok: boolean
  slots: CalendarSlot[]
}

export interface CalendarQueueResponse {
  ok: boolean
  queued: number
}

/** Fallback for endpoints whose exact shape is not typed yet. */
export interface ApiResponse {
  ok: boolean
  [key: string]: unknown
}

/* ------------------------------------------------------------------ */
/* Core request                                                        */
/* ------------------------------------------------------------------ */

function withMode(path: string): string {
  if (path.startsWith('/auth')) return path
  const mode = getMode()
  return path + (path.includes('?') ? '&' : '?') + 'mode=' + mode
}

async function req<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch('/api' + withMode(path), {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })
  const data = (await res.json().catch(() => ({}))) as ApiResponse
  if (!res.ok || data.ok === false) {
    throw new Error(
      (typeof data.error === 'string' && data.error) ||
        (typeof data.message === 'string' && data.message) ||
        `Request failed (${res.status})`,
    )
  }
  return data as T
}

/* ------------------------------------------------------------------ */
/* Typed client                                                        */
/* ------------------------------------------------------------------ */

export const apiClient = {
  get: <T>(path: string) => req<T>('GET', path),
  post: <T>(path: string, body?: unknown) => req<T>('POST', path, body === undefined ? {} : body),
  patch: <T>(path: string, body?: unknown) => req<T>('PATCH', path, body ?? {}),
  del: <T>(path: string) => req<T>('DELETE', path),

  /** App status (dry-run flag, pending counts). Public when logged out. */
  getStatus: () => req<StatusResponse>('GET', '/status'),

  /** Currently signed-in operator, or `authenticated: false`. */
  getAuthMe: () => req<AuthMeResponse>('GET', '/auth/me'),

  /** Clients visible to this operator under the current view mode. */
  getClients: () => req<ClientsResponse>('GET', '/clients'),

  /** One client by slug. */
  getClient: (slug: string) => req<ClientDetailResponse>('GET', `/clients/${slug}`),

  /** Activity tracker (all visible clients, or one client via ?client_slug=). */
  getTracker: (clientSlug?: string, status?: string) => {
    const q = new URLSearchParams()
    if (clientSlug) q.set('client_slug', clientSlug)
    if (status) q.set('status', status)
    const qs = q.toString()
    return req<TrackerResponse>('GET', qs ? `/tracker?${qs}` : '/tracker')
  },

  /** Log an activity (starts at status 'Pending'). */
  addTrackerActivity: (body: Record<string, unknown>) =>
    req<ApiResponse>('POST', '/tracker', body),

  /** Move an activity to the next allowed status (skips are blocked). */
  transitionActivity: (id: number, status: string) =>
    req<ApiResponse>('POST', `/tracker/${id}/transition`, { status }),

  /** Per-client summary — the 12 tracked items from PDF Section 8. */
  getSummary: (slug: string) => req<SummaryResponse>('GET', `/summary/${slug}`),

  /** App settings (dry-run flag, integrations, per-client auto-publish). */
  getSettings: () => req<SettingsResponse>('GET', '/settings'),

  /** Set per-client auto-publish (dry-run still blocks any real publish). */
  setAutoPublish: (slug: string, val: boolean) =>
    req<ApiResponse>('POST', `/clients/${slug}/autopublish`, { auto_publish: val }),

  /** Create (or reset + recreate) the demo client with dummy data. */
  seedDemo: (reset: boolean) =>
    req<DemoSeedResponse>('POST', '/demo/seed', reset ? { reset: true } : {}),

  /** Super-admin-only: list all operators. */
  getAdminUsers: () => req<AdminUsersResponse>('GET', '/admin/users'),

  /** Super-admin-only: enable/disable one operator (not your own account). */
  toggleAdminUser: (id: number) => req<ToggleUserResponse>('POST', `/admin/users/${id}/toggle`),

  /** Super-admin-only: login history (newest first). */
  getAdminLogins: () => req<AdminLoginsResponse>('GET', '/admin/logins'),

  /** Super-admin-only: open/close self-registration (invite-only). */
  setRegistration: (allow: boolean) =>
    req<RegistrationResponse>('POST', '/settings/registration', { allow_registration: allow }),

  /** Content queue for one client (all posts; filter client-side). */
  getQueue: (slug: string) => req<QueueResponse>('GET', `/queue/${slug}`),

  /** Update one queued post (edit modal fields). */
  updateQueuePost: (slug: string, id: number, body: Record<string, unknown>) =>
    req<ApiResponse>('PATCH', `/queue/${slug}/${id}`, body),

  /** Approve a draft post (approval gate — no publish happens here). */
  approvePost: (slug: string, id: number) => req<ApiResponse>('POST', `/queue/${slug}/${id}/approve`),

  /** Schedule an approved/draft post for a date. */
  schedulePost: (slug: string, id: number, scheduledDate: string) =>
    req<ApiResponse>('POST', `/queue/${slug}/${id}/schedule`, { scheduled_date: scheduledDate }),

  /** Publish now — backend enforces dry-run + approval + connection guards. */
  publishPost: (slug: string, id: number) => req<ApiResponse>('POST', `/queue/${slug}/${id}/publish`),

  /** Delete one queued post. */
  deleteQueuePost: (slug: string, id: number) => req<ApiResponse>('DELETE', `/queue/${slug}/${id}`),

  /** Content calendar slots for one client (month view). */
  getCalendar: (slug: string) => req<CalendarResponse>('GET', `/calendar/${slug}`),

  /** Generate a month of calendar slots from keywords + content mix. */
  generateCalendar: (slug: string, year: number, month: number) =>
    req<CalendarGenerateResponse>('POST', `/calendar/${slug}/generate`, { year, month }),

  /** Queue all generated slots as drafts in the content queue. */
  queueCalendar: (slug: string) => req<CalendarQueueResponse>('POST', `/calendar/${slug}/queue`),

  /** Reviews for one client (pending replies by default). */
  getReviews: (slug: string) => req<ReviewsResponse>('GET', `/reviews/${slug}`),

  /** Trigger a review check (polls Google for new reviews). */
  checkReviews: (slug: string) => req<ApiResponse>('POST', `/reviews/${slug}/check`),

  /** Save a reply draft for one review (by review_name). */
  saveReviewReply: (slug: string, reviewName: string, replyText: string) =>
    req<ApiResponse>('PATCH', `/reviews/${slug}`, { review_name: reviewName, reply_text: replyText }),

  /** Send a reply to Google — backend enforces the dry-run guard. */
  sendReviewReply: (slug: string, reviewName: string, replyText: string) =>
    req<ApiResponse>('POST', `/reviews/${slug}/send`, { review_name: reviewName, reply_text: replyText }),

  /** Saved audit result for one client (null when never run). */
  getAudit: (slug: string) => req<AuditResponse>('GET', `/audit/${slug}`),

  /** Run an audit (mode 'manual' with profile fields, or 'api' live). */
  runAudit: (slug: string, body: Record<string, unknown>) =>
    req<AuditRunResponse>('POST', `/audit/${slug}`, body),

  /** Push High/Medium findings to the Activity Tracker. */
  pushAudit: (slug: string) => req<AuditPushResponse>('POST', `/audit/${slug}/push`),

  /** Keywords for one client + whether DataForSEO is configured. */
  getKeywords: (slug: string) => req<KeywordsResponse>('GET', `/keywords/${slug}`),

  /** Add a keyword. */
  addKeyword: (slug: string, body: Record<string, unknown>) =>
    req<ApiResponse>('POST', `/keywords/${slug}`, body),

  /** Update one keyword. */
  updateKeyword: (slug: string, id: number, body: Record<string, unknown>) =>
    req<ApiResponse>('PATCH', `/keywords/${slug}/${id}`, body),

  /** Delete one keyword. */
  deleteKeyword: (slug: string, id: number) => req<ApiResponse>('DELETE', `/keywords/${slug}/${id}`),

  /** Fetch keyword ideas from DataForSEO (needs credentials in Settings). */
  fetchDataForSeo: (slug: string, seed: string, location: string) =>
    req<DataForSeoResponse>('POST', `/keywords/${slug}/dataforseo`, { seed, location }),

  /** Optimization proposals for one client. */
  getOptimizations: (slug: string) => req<OptimizationsResponse>('GET', `/optimizations/${slug}`),

  /** Propose an optimization (status starts as 'proposed'). */
  addOptimization: (slug: string, body: Record<string, unknown>) =>
    req<ApiResponse>('POST', `/optimizations/${slug}`, body),

  /** Update an optimization (incl. status moves). */
  updateOptimization: (slug: string, id: number, body: Record<string, unknown>) =>
    req<ApiResponse>('PATCH', `/optimizations/${slug}/${id}`, body),

  /** Apply an APPROVED optimization to Google — backend enforces the same dry-run + approval gates as publishing. */
  applyOptimization: (slug: string, id: number) =>
    req<ApiResponse>('POST', `/optimizations/${slug}/${id}/apply`),

  /** Delete an optimization proposal. */
  deleteOptimization: (slug: string, id: number) =>
    req<ApiResponse>('DELETE', `/optimizations/${slug}/${id}`),

  /** Planned media items for one client. */
  getMedia: (slug: string) => req<MediaResponse>('GET', `/media/${slug}`),

  /** Queue a media item (photo/video) for one client. */
  addMedia: (slug: string, body: Record<string, unknown>) =>
    req<ApiResponse>('POST', `/media/${slug}`, body),

  /** Upload a queued media item to Google — backend enforces dry-run + URL guards. */
  publishMedia: (slug: string, id: number) => req<ApiResponse>('POST', `/media/${slug}/${id}/publish`),

  /** Tracked competitors for one client + whether DataForSEO is configured. */
  getCompetitors: (slug: string) => req<CompetitorsResponse>('GET', `/competitors/${slug}`),

  /** Add a competitor manually. */
  addCompetitor: (slug: string, body: Record<string, unknown>) =>
    req<ApiResponse>('POST', `/competitors/${slug}`, body),

  /** Update a tracked competitor — numbers change records a trend snapshot. */
  updateCompetitor: (slug: string, id: number, body: Record<string, unknown>) =>
    req<ApiResponse>('PATCH', `/competitors/${slug}/${id}`, body),

  /** Remove a tracked competitor. */
  deleteCompetitor: (slug: string, id: number) =>
    req<ApiResponse>('DELETE', `/competitors/${slug}/${id}`),

  /** Find competitors via DataForSEO Maps lookup (needs credentials in Settings). */
  fetchCompetitorsDataForSeo: (slug: string, keyword: string, location: string) =>
    req<DataForSeoCompetitorsResponse>('POST', `/competitors/${slug}/dataforseo`, {
      keyword,
      location,
    }),

  /** Compiled reports + perf/activity keys for one client. */
  getReports: (slug: string) => req<ReportsResponse>('GET', `/reports/${slug}`),

  /** Live 180-day performance from Google (read-only; connected clients only). */
  getReportPerformance: (slug: string) => req<PerformanceResponse>('GET', `/reports/${slug}/performance`),

  /** Compile a report for a period (manual numbers + optional live pull). */
  compileReport: (slug: string, body: Record<string, unknown>) =>
    req<CompileReportResponse>('POST', `/reports/${slug}/compile`, body),

  /** Full pipeline (17 PDF stages + next-cycle marker) for one client. */
  getPipeline: (slug: string) => req<PipelineResponse>('GET', `/pipeline/${slug}`),

  /** Creative briefs + QA checklist for one client. */
  getCreatives: (slug: string) => req<CreativesResponse>('GET', `/creatives/${slug}`),

  /** Add a creative brief (manual form). */
  addCreative: (slug: string, body: Record<string, unknown>) =>
    req<ApiResponse>('POST', `/creatives/${slug}`, body),

  /** Generate a brief from a queued post (links the brief to the post). */
  creativeFromPost: (slug: string, postId: number) =>
    req<ApiResponse>('POST', `/creatives/${slug}/from-post/${postId}`),

  /** Update a creative brief (edit modal, QA save, status change). */
  updateCreative: (slug: string, id: number, body: Record<string, unknown>) =>
    req<ApiResponse>('PATCH', `/creatives/${slug}/${id}`, body),

  /** Delete a creative brief. */
  deleteCreative: (slug: string, id: number) => req<ApiResponse>('DELETE', `/creatives/${slug}/${id}`),

  /** Sign out (clears the server session). */
  logout: () => req<ApiResponse>('POST', '/auth/logout'),
}

export const reportUrl = (id: string | number): string => `/api/report/${id}`
