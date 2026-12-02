# Database migrations

This project uses [Supabase CLI migrations](https://supabase.com/docs/guides/deployment/database-migrations). The CLI records each applied timestamp in `supabase_migrations.schema_migrations`, so running `db:migrate` again skips migrations already applied.

From this checkout, link the intended Supabase project once:

```sh
npx supabase login
npx supabase link --project-ref <project-ref>
```

The project ref is the subdomain of `VITE_SUPABASE_URL`. The link is stored locally in `supabase/.temp/` and is not committed. The Supabase API secret key is not a database password.

```sh
npm run db:migrate:status             # Compare local and remote history
npm run db:migrate:preview            # Show pending migrations without applying
npm run db:migrate                    # Apply pending migrations to the linked project
npm run db:migration:new -- add_table # Create a timestamped migration file
```

`db:migrate` shows the target and asks for confirmation. It only pushes migrations; it does not sync vault secrets. Keep later schema changes in new migration files. Run the preview before applying, especially when using a different worktree or project. Do not use `db reset --remote` for deployment.
