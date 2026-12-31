# Optional API safeguards

The persistent API guard supplements the per-isolate and optional edge limits.

- Provision the existing D1 binding `DB`.
- Set `SECURITY_GUARD_ENABLED` to `true` and provision a unique, random `SECURITY_RATE_LIMIT_SALT` as a runtime secret (at least 32 characters). Never commit the value. Use independently generated secrets for separate environments.
- Test the configuration on staging before production. The guard initializes its own counter table and expires its pseudonymous request buckets. Raw client IPs are not stored by the guard.
- The limits are tunable application-level request thresholds, not upstream provider quota or spend guarantees. Monitor shared-IP usage, traffic volume and provider costs. Native clients without browser Origin headers remain supported.
- If the guard cannot access its database or secret it returns a temporary service error for protected APIs, with the supported basic-routing fallback hint for routing endpoints. Static map assets remain available.
- The guard can be disabled via the runtime feature flag if a rollback is needed. Keep existing upstream WAF, authentication and provider controls in place.
