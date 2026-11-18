# Backups

Every night at 03:00 launchd runs `scripts/backup.sh` (job `com.forge.backup`, plist in
`deploy/launchd/`, log in `~/Library/Logs/forge-backup.log`):

1. `pg_dump` of production, encrypted with age to `~/.config/forge/backup.pub`, written to
   `~/.config/forge/backups/` (30 days kept).
2. The same file copied into `~/.config/forge/backup-repo`, a clone of the private GitHub repo
   `doxuta/forge-backups`, committed and pushed. This is the copy that survives the Mac.

A run that cannot dump, prune or push exits non-zero and raises a macOS notification; the local
file of that run, once written, is never removed by a later failure.

## The key

Restoring needs `~/.config/forge/backup.key`. It is not in any repository. Keep a second copy
outside this Mac (a password manager): without it the dumps on GitHub cannot be read.

## Restore

    scripts/restore.sh <file.dump.age>        # into production: read the script first

A drill that does not touch production (done on 2026-11-18 with the dump pulled back from GitHub:
28 tables, the same row counts as production):

    docker start forge-pg-sim
    docker exec forge-pg-sim psql -U forge -d forge -c "create database restore_drill"
    age -d -i ~/.config/forge/backup.key <file.dump.age> |
      docker exec -i forge-pg-sim pg_restore -U forge --no-owner -d restore_drill
    docker exec forge-pg-sim psql -U forge -d restore_drill -c "select count(*) from weigh_ins"
    docker exec forge-pg-sim psql -U forge -d forge -c "drop database restore_drill"

Deploys still take their own dump first (`FORGE_BACKUP_DEST=$HOME/.config/forge/backups
bash scripts/backup.sh`): without `FORGE_BACKUP_GIT` that one stays local.
