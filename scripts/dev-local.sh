#!/usr/bin/env bash
# Runs the API with its own local database, so .env and the live data are not used.
#   pnpm dev:local
# Data is kept in .local-db and pictures in .local-uploads. Delete both to start again.
set -euo pipefail
cd "$(dirname "$0")/.."

command -v mongod >/dev/null || { echo "Install MongoDB first: https://www.mongodb.com/docs/manual/installation/"; exit 1; }

export PORT=5000 NODE_ENV=development CLIENT_URL="${CLIENT_URL:-http://localhost:5173}"
export MONGO_URI="mongodb://127.0.0.1:27018/blog_local"
export UPLOAD_DIR="$PWD/.local-uploads"
# Empty, so that values in .env are not used: pictures and emails stay on this computer
export CLOUDINARY_URL= SMTP_URL=
# Emails are printed here instead of sent
export MAIL_CONSOLE=1
export JWT_SECRET="only-for-local-use"

in_use() { (exec 3<>"/dev/tcp/127.0.0.1/$1") 2>/dev/null; }
for port in 5000 27018; do
  if in_use "$port"; then echo "Port $port is in use. Is another copy running?"; exit 1; fi
done

mkdir -p .local-db
mongod --dbpath .local-db --port 27018 --bind_ip 127.0.0.1 --logpath .local-db/mongod.log &
database=$!
trap 'kill "$database" 2>/dev/null; wait "$database" 2>/dev/null || true' EXIT

# Fails and stops here if the port is taken or the database did not start
for _ in $(seq 30); do
  kill -0 "$database" 2>/dev/null || { echo "The database did not start. See .local-db/mongod.log"; exit 1; }
  in_use 27018 && break
  sleep 0.5
done

node scripts/seedPosts.js
node server.js
