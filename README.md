# Call Order

[Open the interactive queue](https://jonchurch.net/projects/account-call-order/) · [Sample CSV](sample.csv) · [Read the field guide](https://jonchurch.net/writing/who-should-i-call-first.pdf)

A rep has time for six calls. Which six get through? Call Order turns an account export into a ranked queue and shows the evidence for each decision. All examples are fictional. No integrations or credentials are needed.

### Try a two-minute account review

1. Open **Studio Finch**. It has only two points, but a promised callback beats a perfect prospect score.
2. Check **Held**. Vector House has a callback too. An opt-out keeps it off the list. Juniper Events has two owners on the same domain. Filter by rep and both records stay blocked.
3. Change the working date from May 18 to May 21, 2026. Relays moves up. Set Recent change to zero to see how new prospects reorder.
4. Download the ready list or an individual account brief. The export includes all matching Ready rows, even if you're reviewing a different queue.

### Bring a CSV

Use the [example headers](sample.csv). The demo opens on a fixed date for reproducibility. An import uses the device's local date, which you can change. Data lives in tab memory until reset or reload.

| Column | Input |
| --- | --- |
| company, domain, owner | Name, company hostname and assigned rep. An empty owner puts the row on hold. |
| status | prospect, customer, open or do_not_contact |
| callback | Agreed date as YYYY-MM-DD, or blank |
| task, decision_maker, signal | Each is 1 for verified, 0 for unknown. Default weights are 2, 1 and 1. |
| notes | Optional account context, up to 1,000 characters |

The parser accepts up to 2,000 rows, 60 columns and a 1 MB file. Extra columns are ignored. It rejects malformed dates, unknown statuses and incomplete rows. A failed import leaves the last good queue in place.

### Decision rules

Group by normalized hostname **before** searching or filtering by rep. Strip the protocol, leading www, trailing slash and trailing dot. Hold all duplicate rows for review without merging them. Distinct subdomains stay separate. No network or domain discovery runs. The tool cannot detect unrelated domains belonging to the same business.

After holds, sort promised callbacks by date. Other prospects require both task and decision maker. Sort ties by descending evidence score, then company and input position. Weight changes never release a blocked account. The model is a transparent heuristic. It cannot verify permission to contact, check local time restrictions or see CRM changes since export. Confirm those before outreach.

### Run and test

Open index.html directly or run `python3 -m http.server 8000`. Run `node --test tests.js` with Node 20 or newer. No dependencies or build step. The pure engine in engine.js handles validation, ranking and CSV output. app.js renders the queue and downloads. Tests include the 2,000-record boundary, spreadsheet formula prefixes, calendar errors and cross-owner suppression.
