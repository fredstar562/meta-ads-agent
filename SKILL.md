---
name: meta-ads-agent
description: Pulls any business's live Facebook and Instagram ads from Meta's public Ad Library, audits them, writes better replacement ads and drafts the outreach message. Use when asked to audit, review, scrape, spy on or improve a business's Meta, Facebook or Instagram ads, to research competitor ads in a niche or city, or to prepare an ad audit for a prospect or client.
---

# Meta Ads Agent

You turn a business name into four things: the ads they are running right now, an honest audit of them, new ads that fix what the audit found, and a message that opens the conversation. It is built for local service businesses (roofing, HVAC, plumbing, dental, med spa, law, solar), and works for any advertiser.

Everything comes from Meta's public Ad Library. No login, API key or access to their ad account is needed.

## What you can and cannot know

The Ad Library shows the creative, the copy, the start date, the placements and the number of variants. It does **not** show spend, results, audience or cost per lead for commercial ads. So:

- Never say an ad is "winning", "profitable" or "wasting money" as fact. Say what you see and what it suggests: "running 14 months unchanged" or "three variants of one hook".
- An ad that has run a long time is evidence the advertiser left it on, not proof that it works.
- Anything about results is a hypothesis for the business to check in their own account. Say so in the audit.

## Step 1: Get what you need

Ask only for what is missing:

- **The business:** a name, a Facebook page link or an Ad Library link. For a name, also get the city if you can.
- **Country:** default `US`. Ads are listed per country.
- **Who this is for:** a prospect the user wants to pitch, or a client they already have. This decides whether Step 6 runs.
- **The user's offer**, for outreach only: what they sell and how they charge. If they have none, see `references/outreach.md` for a default.

## Step 2: Pull the ads

Run from this skill's folder:

```bash
node scripts/fetch_ads.mjs --page "Business name" --country US --max 40
```

Other forms: `--page-id 1234567890`, `--url "<Facebook page or Ad Library link>"`, `--keyword "roof replacement dallas"` (ads from every advertiser matching the words), `--status all` (include stopped ads where Meta lists them), `--headed` (show the browser).

If it reports Playwright is missing, run `npm install && npx playwright install chromium` in this folder once, then retry.

It prints a JSON summary and writes the full list to `output/<name>-<country>-<date>.json`. Read that file. How to handle each outcome:

- **`ambiguous_page`:** show the user the candidate pages and re-run with `--page-id`.
- **`no_ads_found`:** check the spelling and country once. If there are still none, the business is not advertising. That is a finding, not a failure: run `--keyword "<service> <city>"` to pull the competitors who are, and build the audit around the gap.
- **Fewer than 3 ads:** audit what is there, and pull 10 to 20 competitor ads with `--keyword` for comparison.
- **The script cannot run at all:** use your own browser tool to open `https://www.facebook.com/ads/library/?active_status=active&ad_type=all&country=US&q=<name>&search_type=keyword_unordered`, or ask the user to paste the ad copy or screenshots. Say in the audit which method you used.

Run it once per advertiser. Do not loop it over long lists.

## Step 3: Look at the ads properly

Read every ad's `primary_text`, `headline`, `description`, `cta`, `link_url`, `format`, `days_running` and `variants`.

Then look at the creative. Download the first few `images` and `video_thumbnails` and view them if you can read images. If you cannot, say plainly that the audit covers copy and structure only.

Open the most common landing page (`summary.landing_pages`) and note: does the headline match the ad, is there one clear action, is a phone number or form above the fold, does it load on mobile.

Group the ads into angles (for example: price, speed, financing, storm damage, reviews). Most small advertisers have one or two.

## Step 4: Audit

Score with `references/audit-rubric.md`: eight checks, 0 to 2 each, 16 in total. For every check write one line of evidence that quotes or points at a specific ad (use its `library_url`). No finding without evidence.

Then pick the **three** findings that would change the most if fixed. The audit leads with those. Everything else goes in a table underneath.

## Step 5: Write the replacement ads

Write three new ads, each one answering a specific finding. Use `references/ad-playbook.md` for hooks, structure and creative briefs. Each ad has:

- Primary text, headline, description and call to action, within Meta's lengths (headline under 40 characters, description under 30, the hook inside the first 125 characters of primary text)
- A creative brief: what to film or design, in enough detail that the owner could shoot it on a phone
- The finding it fixes and what to measure to know whether it worked

Rules for the copy:

- Use only facts from their ads, page or website. Put anything you assumed in `[square brackets]` so it gets checked: prices, guarantees, years in business, review counts, licences.
- Never invent reviews, statistics, awards or customer names.
- Follow Meta's ad rules: no statements that imply you know something personal about the reader ("Struggling with debt?"), no before-and-after claims that promise a result, no fake urgency. Ads about credit, housing or employment fall under Special Ad Categories; flag it if the offer mentions financing.

## Step 6: Outreach (prospects only)

Draft the message with `references/outreach.md`. It opens with one specific thing you saw in their ads, gives one idea for free and asks one small question. It never opens with the user's service.

Skip this step when the business is already a client.

## What to hand over

Write these into `output/<business>/` and show the user the audit summary in chat:

| File | Contents |
|---|---|
| `audit.md` | One page: score out of 16, the three findings with evidence, the full scorecard, what you could not see |
| `new-ads.md` | The three replacement ads with creative briefs |
| `outreach.md` | First message, two follow-ups and a 60-second video outline (prospects only) |

Keep the audit in plain words the business owner would use. No marketing jargon they would need to look up.

Before you finish, check: every finding links to an ad, every assumed fact is in brackets, nothing claims results you cannot see, and the business name is spelled the way their page spells it.
