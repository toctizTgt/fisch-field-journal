import { getStorageMode, purgeInactiveAccounts } from "../src/lib/db";

async function main() {
  const mode = getStorageMode();
  const purged = await purgeInactiveAccounts(new Date());
  console.log(
    `[db:purge] storage=${mode} deleted_inactive_accounts_over_30d=${purged}`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
