# Privacy Policy

This policy explains which data Danfy handles, why, for how long, and what your rights are under the Brazilian General Data Protection Law (LGPD, Law no. 13,709/2018). In short: **we process and discard** your invoice XML, and we only store anything if you have an account.

## 1. Who we are

Danfy is a service that generates the DANFSe (the auxiliary document of the National NFS-e) as a PDF from the invoice XML. Danfy is not an official service of the Brazilian Federal Revenue Service or of the National NFS-e System. For any privacy matter, contact {{CONTATO}}.

## 2. The invoice XML: we process and discard

- The XML you send is read and processed in memory, only for as long as needed to validate it and generate the PDF.
- **The XML is never stored**: it does not go to a database, file storage, disk, logs, error monitoring or usage analytics.
- Our technical logs keep only a request identifier, the channel used (website or API), the result code, the duration and a fingerprint (SHA-256 hash) of the XML, which cannot be used to rebuild its content.
- The name of the uploaded file is not logged either.

## 3. What we store, and only with an account

Without an account, nothing from your document stays with us: the PDF is delivered to you and discarded.

With an account, we store:

- **Registration data:** name, email and authentication data (a password protected by a hash, or the link to the Google or Microsoft login provider when you choose to sign in with them).
- **The generated PDF and its metadata** (for example, invoice number and key, date and status of the generation), so you can browse your history. The PDF is stored for **{{DIAS}} days** and is deleted automatically afterwards.
- **API keys:** we store only the key hash and a prefix for identification; the full key is shown only once.
- **Usage counters** (daily or monthly quota) and audit records of administrative actions.

A DANFSe PDF contains data that is already in the invoice (such as tax IDs, names and amounts). That is why it is accessible only to the account that generated it, through short-lived signed links.

## 4. Use without an account and your IP

To limit abuse of the anonymous service, we apply a daily limit per visitor. Your IP address is **never stored in clear text**: it is turned into an irreversible code (an HMAC, using a secret key of ours) and only that code is used to count the day's submissions. For bot protection, your IP address is also sent to Cloudflare Turnstile on anonymous submissions and sign-up.

## 5. What we use the data for

- Provide the service (validate the XML, generate and deliver the PDF and keep the account history).
- Protect the service against fraud and abuse, enforce usage limits and investigate failures.
- Communicate with you (sign-up confirmation, password recovery and service notices).
- Comply with legal obligations.

The legal bases are performance of the contract with you (the service you requested), legitimate interest (security and abuse prevention) and compliance with a legal obligation. We do not sell personal data or use it for advertising.

## 6. Who processes data on our behalf (subprocessors)

We use the providers below. Whenever the service allows it, hosting and data stay in São Paulo.

- **Vercel:** hosting of the application and of the functions that process the XML, in the São Paulo region; it also provides cookie-free traffic measurement.
- **Supabase:** database, authentication and PDF storage, with the project hosted in São Paulo.
- **Cloudflare:** anti-bot verification (Turnstile) on anonymous submissions and sign-up, and network protection.
- **Resend:** delivery of the service emails (sign-up confirmation, password recovery and notices).
- **Sentry:** application error monitoring, configured to never receive the XML or the PDF.

Some of these providers may process data outside Brazil (for example, email and monitoring). In those cases the international transfer takes place with the safeguards provided by the LGPD.

## 7. Cookies

We use only what is necessary: a cookie to remember your theme (light, dark or automatic), one for the language and the session cookies of your account. Traffic measurement does not use tracking cookies.

## 8. Your rights (LGPD)

You may, at any time, request:

- confirmation that we process your data, and access to it;
- correction of incomplete or outdated data;
- anonymization, blocking or deletion of unnecessary data or data processed in non-compliance;
- data portability;
- information about whom we share data with;
- withdrawal of consent, where consent is the legal basis;
- **account deletion**: when you delete your account, we erase your PDFs, history and API keys.

To exercise any right, write to {{CONTATO}}. You may also complain to the Brazilian National Data Protection Authority (ANPD).

## 9. Retention

- XML: never stored.
- PDF and generation metadata: {{DIAS}} days, accounts only; removal is automatic.
- Account data: until the account is deleted.
- Technical logs without document content: for as long as needed for security and diagnostics.

## 10. Security

We use encrypted connections, row-level access control in the database, API keys stored only as hashes, private storage with short-lived signed links, two-step authentication for administration and browser security headers. No system is fully immune; if a relevant incident occurs, we will notify you and the ANPD as required by law.

## 11. Changes to this policy

We may update this policy. Relevant changes will be announced on the website and, for account holders, by email.

## 12. Contact

Questions or requests about privacy: {{CONTATO}}.
