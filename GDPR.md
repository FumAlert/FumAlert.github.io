# GDPR notes for the operator

Checked on 22 December 2026 against the code and a browser recording of its requests. This is a working document, not legal advice. The public version is the privacy page in `index.html` (`#privacy`).

## Before you publish

1. Fill in `OPERATOR` in `js/config.js`: the name of the person or organisation that runs the site, and a public email address. Use a dedicated mailbox, because the address will be visible to everyone.
2. Run `python3 -m pipeline.check_publish`. It fails until both are there.
3. Decide about a postal address. [Law 365/2002, art. 5](https://legeaz.net/legea-365-2002-comertului-electronic/articolul-5-furnizarea-serviciilor-societatii-informationale) asks online service providers to show their name, address and contact details. Whether it covers a free, non-commercial site is unclear, since the law describes services with an economic benefit. An organisation should show its registered office. A private person should ask a lawyer before publishing a home address.
4. Check the email address in your git settings. A public repository shows it in every commit. GitHub offers a private `noreply` address for this.
5. Check that you can keep the promises on the privacy page: answers within one month, and messages deleted 12 months after a conversation ends. The 12 months are our proposal. Change both languages if you choose another period.

## What happens to personal data

| Data | Who receives it | When | Legal basis | Kept |
|---|---|---|---|---|
| IP address, browser data | GitHub (Pages) | Every visit | Legitimate interest, art. 6(1)(f) | By GitHub, period not stated |
| IP address, browser data, site address, map area | OpenStreetMap Foundation and its CDN | When the street map is shown | Same | By OSMF: detailed usage 180 days, other logs "temporary" |
| Search text, plus the data above | OpenStreetMap Foundation (Nominatim) | Enter pressed with no local match | Same | By OSMF, as above |
| IP address, browser data, site address, map area | NASA (GIBS) | Satellite image layer chosen | Same | By NASA |
| Language choice | Nobody, stays in the browser | Language switch used | Needed for a requested function, Law 506/2004 art. 4(6) | Until the visitor clears it |
| Email address and message | Operator and its email provider | Someone writes | Legitimate interest, or legal duty for GDPR requests | 12 months after the conversation ends |

Air quality and wind data describe places, not people, and the browser reads it from the site itself. The EEA and Open-Meteo never see visitors.

The site sets no cookies and has no server, so the operator holds no visitor data. GitHub, OSMF and NASA decide themselves how to use what they receive. The operator is still responsible for having chosen to connect visitors to them, so it must inform people and have a legal basis.

This table also serves as the record of processing (art. 30). Add the operator's name and contact to your copy, and update it when something changes.

## Legitimate interest assessment

- **Interest:** the public can see fires detected by satellite on a readable map.
- **Necessity:** a map needs map images, and GitHub Pages is the free host. Fonts, Leaflet, settlement search and fire data are served from the site itself to avoid more outside requests. NASA and Nominatim are contacted only after an action by the visitor, and the search box says so before sending anything.
- **Balance:** the data is limited to what any website visit reveals. There is no profiling, advertising or tracking. People can expect a map to load map images. The remaining risk is that a search may contain a home address, which is why the notice appears first.
- **Conclusion:** legitimate interest can be relied on. Review it if a new outside service is added.

## Why there is no cookie banner or impact assessment

- **Banner:** the only stored item is the language, saved after the visitor clicks the switch. Statistics, adverts or embedded social media would change this answer.
- **Impact assessment (art. 35):** no large-scale monitoring of people, no sensitive data, no profiling. Look again before Phase 5 (reports from people, evidence) and Phase 6 (saved areas, notifications), because these could collect locations or contact details.
- **Data protection officer:** not needed for the current activity.

## Transfers outside the EU

- **GitHub, US:** GitHub [states](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement) that it is certified under the EU-US Data Privacy Framework. The framework is in force, but [an appeal against it](https://iapp.org/news/a/european-general-court-dismisses-latombe-challenge-upholds-eu-us-data-privacy-framework) is reported as pending. Check it once a year.
- **OSMF, UK:** covered by the EU adequacy decision, [renewed until 27 December 2031](https://www.freeths.co.uk/insights-events/legal-articles/2026/european-commission-renews-uk-adequacy-decisions-until-27-december-2031/). Tile servers are chosen by a CDN and may be elsewhere.
- **NASA, US:** a public agency outside the framework. This is the weakest point. The layer loads only when chosen and its name says it comes from NASA. If a lawyer finds this insufficient, remove the layer: nothing else depends on it.

## Rules for news and map data

- No names, street addresses, photos, phone numbers or health details of private individuals in `news.json`, even if the article has them.
- Place reports at the settlement, never at a house.
- Never write that a person or a community caused a fire. A stated cause needs a named source.
- Link only to articles that matter for the detection. Remove a link if the article has been withdrawn.

A detection in a small village can still point to a few homes. Treat a complaint about one seriously.

## When someone writes

1. Note the date. The answer is due within one month (art. 12). It is free of charge.
2. Ask for proof of identity only if you truly need it, and never for a copy of an ID card by default.
3. Objection or removal: hide the news item first if harm is plausible, then decide. Record what you decided and why.
4. Visitor logs: explain that you hold none, and point to GitHub, OSMF and NASA.
5. Removed items stay in the git history of a public repository. If the item contained personal data, the history must be cleaned as well.

## If something goes wrong

A breach here would most likely be a hacked mailbox or personal data published by mistake. Write down what happened. If people are at risk, report it to [ANSPDCP](https://www.dataprotection.ro/) within 72 hours of finding out (art. 33). Tell the people affected if the risk is high (art. 34).

## When to update this

Any new outside host, stored item, form, statistic or notification needs a change to the privacy page in both languages and to this file, before it goes live. A test fails when the list of allowed hosts in `index.html` changes, as a reminder.

- **Publishing:** the workflow runs `check_publish` first and publishes nothing while it fails. Keep that step.
- **RNMCA access:** the API request may need a CNP. That stays between the operator and RNMCA, never in the repository.
- **Phase 6:** browser notifications need consent.

## Sources

[GitHub Pages, data collection](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages) · [OSMF privacy policy](https://osmfoundation.org/wiki/Privacy_Policy) · [NASA privacy](https://www.nasa.gov/privacy) · [GDPR](https://eur-lex.europa.eu/eli/reg/2016/679/oj) · [Law 506/2004, art. 4](https://legeaz.net/legea-506-2004-prelucrare-date-caracter-personal/articolul-4) · [EU decision on the UK](https://europa.eu/newsroom/ecpc-failover/pdf/ip-25-3059_en.pdf)
