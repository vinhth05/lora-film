# Enterprise RBAC hardening

## Security model

The authorization model is RBAC with permission-level enforcement:

- Roles are bundles of permissions; business endpoints authorize permissions where a granular capability exists.
- `ADMIN` is the only global application override. No permission code can promote a token to `ROLE_ADMIN`.
- Protected roles are code-recognized identities and cannot be changed or deleted through runtime APIs.
- New runtime roles must use the `CUSTOM_` namespace so they cannot impersonate a role hard-coded by another service.
- System permissions are catalog-as-code and read-only at runtime. Runtime extension permissions must use `CUSTOM_`.
- Delegated IAM operators may only add or remove permissions they hold themselves.
- Role assignment is denied when the target role contains authorities the operator cannot delegate.
- An operator cannot change their own role/status, and the last active administrator cannot be demoted or locked.
- Permission/role/account changes revoke affected access sessions so stale authorization claims stop working.

## Control matrix

| Capability | Permission | Key guardrail |
|---|---|---|
| View identity accounts | `ACCOUNT_VIEW` | Does not imply mutation |
| Lock/unlock accounts | `ACCOUNT_STATUS_UPDATE` | No self-lock; last-admin protection |
| Assign account roles | `ACCOUNT_ROLE_ASSIGN` | Delegation subset check; no self-change |
| View auth audit | `AUTH_AUDIT_VIEW` | Separate from account administration |
| View business audit | `USER_AUDIT_VIEW` | Separate audit boundary |
| Create/update/delete custom roles | `ROLE_CREATE`, `ROLE_UPDATE`, `ROLE_DELETE` | `CUSTOM_` namespace and subset checks |
| View permission registry | `PERMISSION_VIEW` | Read-only system catalog |
| Manage custom permission metadata | `PERMISSION_CREATE`, `PERMISSION_UPDATE`, `PERMISSION_DELETE` | `CUSTOM_` only; assigned permissions cannot be deleted |

`SYSTEM_CONFIGURATION` is retained for configuration-specific use. It is no longer a blanket alias for account or audit administration.

## Deployment

1. Back up the auth database.
2. Apply `docs/database/mysql/migrations/20260803_enterprise_rbac_hardening.sql`.
3. Deploy auth-service, user-service, API gateway, then the client.
4. Force existing privileged users to sign in again; role updates also revoke affected sessions automatically.
5. Verify one ADMIN and one limited IAM operator against the account, role, permission, and audit endpoints.

The migration preserves roles that previously held `SYSTEM_CONFIGURATION` by granting the new explicit account and audit read/write permissions. Review those migrated grants after rollout and remove any that are unnecessary for each job function.
