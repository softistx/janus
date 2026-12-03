---
'@softistx/janus-oidc': minor
---

Every end-session refusal now carries a stable `error_reason` in its JSON body beside `error: "invalid_request"` and the `error_description`: `redirect_not_registered`, `unknown_client`, `repeated_parameter`, `unsupported_content_type`, `body_too_large` and `method_not_allowed`. The `EndSessionRefusalReason` type and the `END_SESSION_REFUSAL_REASONS` constants are exported, and the troubleshooting page lists the codes. Closes #1143.
