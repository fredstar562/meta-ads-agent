# Meta Ads Agent

A skill for Claude Code, Codex and other AI coding agents. Give it a business name and it:

1. **Pulls their live Facebook and Instagram ads** from Meta's public Ad Library
2. **Audits them** against an eight-point scorecard, with evidence for every finding
3. **Writes three better ads**, each with a creative brief the owner can shoot on a phone
4. **Drafts the outreach message** that opens the conversation

No login, API key or access to their ad account. Built for local service businesses (roofing, HVAC, plumbing, dental, med spa, solar) and works for any advertiser.

## Install

You need [Node.js](https://nodejs.org) 18 or later.

**Claude Code**

```bash
git clone https://github.com/fredstar562/meta-ads-agent ~/.claude/skills/meta-ads-agent
cd ~/.claude/skills/meta-ads-agent
npm install && npx playwright install chromium
```

**Codex and other agents**

```bash
git clone https://github.com/fredstar562/meta-ads-agent ~/.agents/skills/meta-ads-agent
cd ~/.agents/skills/meta-ads-agent
npm install && npx playwright install chromium
```

Start a new session so the agent picks the skill up.

## Use

Ask in plain words:

- "Audit the Meta ads for Smith Roofing in Dallas."
- "Pull every ad running for roof replacement in Phoenix and tell me what angles they use."
- "This is my client's page: facebook.com/smithroofing. Write three ads better than what they have."

You get three files in `output/<business>/`:

| File | Contents |
|---|---|
| `audit.md` | Score out of 16, the three biggest findings with links to the ads, the full scorecard |
| `new-ads.md` | Three replacement ads: copy, headline, call to action and a creative brief |
| `outreach.md` | First message, two follow-ups and a 60-second video outline |

## Run the ad pull on its own

```bash
node scripts/fetch_ads.mjs --page "Smith Roofing" --country US
node scripts/fetch_ads.mjs --keyword "roof replacement dallas" --max 30
node scripts/fetch_ads.mjs --url "https://www.facebook.com/smithroofing"   # works when Meta shows the page without a login
```

It saves a JSON file with each ad's copy, headline, call to action, link, format, start date, days running, placements and creative links.

## What it can't tell you

The Ad Library shows what a business is running, not how it performs. There is no spend, audience or cost per lead for commercial ads. The skill is written to say so: it reports what it sees and treats anything about results as something to check in the ad account.

## Good to know

- It opens the same public page a person would, once per business. Keep it that way; don't run it over long lists.
- Meta changes that page from time to time. If the pull comes back empty, run it with `--headed` to watch, and open an issue.
- Ads are listed by country. Use `--country` for businesses outside the US.

## Licence

MIT
