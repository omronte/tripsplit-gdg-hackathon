# Security notes

TripSplit is a prototype group-trip planner. It is not a payment processor or a verified identity service.

## Current safeguards

- Guest sessions use a signed, HTTP-only cookie; set a strong, private `AUTH_SECRET`.
- API requests are validated with Zod before database writes.
- Journey APIs check the caller's membership before returning or changing journey data.
- Database operations use Drizzle query builders rather than SQL assembled from user input.
- Production secrets belong in the hosting provider's secret settings, never in the repository.

## Deployment status and limitations

No production database or hosting environment is configured in this repository. Do not enter real personal or financial data until deployment settings, access controls and backups have been reviewed. The guest cookie does not verify identity or support account recovery. The in-memory session design and current prototype do not claim protection against distributed abuse or a formal security audit.

To report a vulnerability, contact the repository owner privately before publishing exploit details.
