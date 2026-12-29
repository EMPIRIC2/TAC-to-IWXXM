# Database Setup Scripts

SQL scripts for creating and configuring database tables in Supabase.

## Scripts

### create_translation_statistics_tables.sql
Creates tables for tracking METAR to IWXXM translation statistics and metrics.

**Features:**
- Tracks conversion success rates
- Stores validation results
- Records performance metrics
- Enables analytics and reporting

**Usage:**
Run in the Supabase SQL Editor or via psql:

```bash
psql -h db.project.supabase.co \
     -U postgres \
     -d postgres \
     -f create_translation_statistics_tables.sql
```

## Prerequisites

- Supabase project with admin access
- PostgreSQL 12+ (provided by Supabase)
- Proper authentication (service role key or direct psql access)

## Maintenance

For production systems, use repo-root Supabase migrations:

```bash
make supabase-reset          # local: apply migrations + seed
supabase link --project-ref ktvxijislbtgqapllmuk
make supabase-push           # remote: push pending migrations
```

Canonical SQL: `supabase/migrations/` (timestamp-ordered). See
[Supabase local development](https://supabase.com/docs/guides/local-development/overview).

## Related Documentation

- [Supabase SQL Editor](https://supabase.com/docs/guides/database/overview)
- [PostgreSQL Documentation](https://www.postgresql.org/docs/)
