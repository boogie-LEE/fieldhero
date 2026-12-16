#!/usr/bin/env bash
# Synthetic only. No credentials, remote targets or existing databases accepted.
set -euo pipefail
umask 077
tmp=$(mktemp -d)
export GNUPGHOME="$tmp/gnupg"
mkdir -m 700 "$GNUPGHOME"
ids=()
cleanup() {
  for id in "${ids[@]}"; do docker rm -f "$id" >/dev/null || true; done
  gpgconf --kill gpg-agent || true
  rm -rf -- "$tmp"
}
trap cleanup EXIT
for i in 0 1; do
  id=$(docker run -d --network none --rm -e POSTGRES_HOST_AUTH_METHOD=trust postgres:17)
  ids+=("$id")
  for retry in {1..60}; do
    if docker exec "$id" pg_isready -U postgres -h 127.0.0.1 >/dev/null; then break; fi
    sleep 1
  done
  docker exec "$id" pg_isready -U postgres -h 127.0.0.1
done
db() { docker exec -i "${ids[$1]}" psql -X -qAt -v ON_ERROR_STOP=1 -U postgres; }
db 0 <<'SQL'
CREATE TABLE invoices(id int primary key, tenant int not null, total numeric(12,2) not null);
CREATE TABLE payments(id int primary key, invoice int references invoices, amount numeric(12,2) not null);
INSERT INTO invoices VALUES(1,1,120.75),(2,1,300),(3,2,500);
INSERT INTO payments VALUES(1,1,20.75),(2,2,300),(3,1,10),(4,1,-10);
ALTER TABLE invoices ENABLE ROW LEVEL SECURITY;
CREATE POLICY tenant_filter ON invoices FOR SELECT USING (tenant=current_setting('fixture.tenant')::int);
SQL
openssl rand -hex 32 > "$tmp/key"
crypt() { gpg --batch --no-symkey-cache --pinentry-mode loopback --passphrase-file "$tmp/key" "$@"; }
docker exec "${ids[0]}" pg_dump -U postgres -Fc postgres | crypt --cipher-algo AES256 --symmetric > "$tmp/db.gpg"
sha256sum "$tmp/db.gpg" > "$tmp/check"
sha256sum -c "$tmp/check"
head -c -32 "$tmp/db.gpg" > "$tmp/truncated"
if crypt -d "$tmp/truncated" >/dev/null 2>&1; then exit 1; fi
crypt -d "$tmp/db.gpg" | docker exec -i "${ids[1]}" pg_restore --exit-on-error --single-transaction -U postgres -d postgres
for i in 0 1; do
  totals=$(db "$i" <<'SQL'
SELECT tenant,sum(total),sum(paid),sum(total-paid) FROM
(SELECT tenant,total,coalesce(sum(amount),0) paid FROM invoices i LEFT JOIN payments p ON p.invoice=i.id GROUP BY i.id) s GROUP BY tenant ORDER BY tenant;
SQL
)
  test "$totals" = $'1|420.75|320.75|100.00\n2|500.00|0|500.00'
  test "$(db "$i" <<< "select count(*) from pg_policies where tablename='invoices' and policyname='tenant_filter'")" = 1
  test "$(db "$i" <<< "select relrowsecurity from pg_class where oid='invoices'::regclass")" = t
done
test "$(db 1 <<'SQL'
CREATE ROLE synthetic_reader;
GRANT SELECT ON invoices TO synthetic_reader;
SET ROLE synthetic_reader;
SET fixture.tenant='1';
SELECT array_agg(id ORDER BY id) FROM invoices;
SET fixture.tenant='2';
SELECT array_agg(id ORDER BY id) FROM invoices;
SQL
)" = $'{1,2}\n{3}'
echo "Synthetic PostgreSQL restore passed: encrypted dump, truncation rejection, balances, adjustments and separate tenant reads."
