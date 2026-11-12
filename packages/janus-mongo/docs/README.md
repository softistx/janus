# @softistx/janus-mongo — documentation

The [README](../README.md) shows the whole wiring in one example; these pages
give the detail.

| Page | Read it when |
| --- | --- |
| [Wiring the stores and the relations](guide/wiring.md) | You are passing MongoDB to `janus()` and `permissions()`, mixing adapters, or handling what a failure throws |
| [Collections and indexes](guide/sync.md) | You are creating the collections and indexes at deploy time, upgrading to a version that adds a field, checking them in CI, or want to know what the database holds |
| [Partitions](guide/partitions.md) | One database serves several issuers or tenants and the same e-mail must be a different user in each |
| [Troubleshooting](troubleshooting.md) | You have an error message and want its cause and its fix |
| [Roadmap](roadmap.md) | You want to know what is coming, what shipped, and what is deliberately not planned |
