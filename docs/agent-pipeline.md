# Codex CLI Civic Monitoring Pipeline

This site should publish only aggregate, anonymized, source-audited data. The UI currently uses prototype data in `src/App.tsx`; replace it only after the pipeline below is producing reviewed output.

## Source Registry

Use multiple independent source classes:

- Official: NCRB reports, state police press notes, district police releases, court portals, e-courts cause lists, government victim-support updates.
- Journalism: national newsrooms, state editions, district reporters, e-paper archives, verified RSS feeds.
- Civil society: women and child safety NGOs, legal aid organizations, helpline trend reports.
- Open web: search APIs and monitored keyword alerts, but never publish from open-web results without a stronger corroborating source.

## Codex CLI Runs

```bash
codex run "collect rape incident reports in India from the approved source registry for the last 24 hours"
codex run "extract state, district, age band, report date, FIR status, accused relationship, and source URLs"
codex run "deduplicate repeated coverage and assign a confidence score with reasons"
codex run "remove all survivor-identifying details and export anonymized aggregates for the dashboard"
```

## Verification Rules

- Require at least two sources, or one primary source such as a police release or court record.
- Separate alleged incident date, report date, arrest date, and court update date.
- Keep uncertain records in a review queue instead of public charts.
- Store source URLs, retrieval time, extracted fields, and confidence reasons for every record.
- Track corrections and deletions with an audit log.

## Privacy Guardrails

- Do not publish names, exact addresses, school names, photos, family details, or article excerpts that could identify a survivor.
- For minors, publish only aggregate age bands.
- Avoid sensational labels and graphic descriptions.
- Let users report an error or request removal of identifying information.

## Suggested Output Shape

```json
{
  "state": "Example State",
  "district": "Example District",
  "ageBand": "13-17",
  "reportDate": "2026-07-05",
  "incidentDateKnown": false,
  "firRegistered": true,
  "arrestReported": false,
  "caseStage": "reported",
  "confidence": 0.82,
  "sourceCount": 3,
  "reviewStatus": "analyst-reviewed"
}
```
