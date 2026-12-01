#!/bin/bash
# The droplet half of deploy.ps1, which copies this to /root/starfold, and
# compose.yaml to /root/starfold/compose.new.yaml, then runs
#   bash /root/starfold/deploy-remote.sh <starfold|paraclete> <tag>
# It points the app's tag in .env (STARFOLD_TAG or PARACLETE_TAG) at the new
# tag, checks the new compose file, then pulls, restarts and health-checks
# only that app's service, so a site deploy never restarts the bot and the
# other way round. If the check fails, it puts the previous tag and compose
# file back. On Paraclete's first deploy there is nothing to go back to, so
# it stops the bot instead (the first run needs auth:setup; see the plan).
# Old images of the app are removed, except the new and previous tags (for a
# rollback) and initial-web (the stopped pre-Ezra site).
# Keep LF line endings (.gitattributes); bash fails on CRLF.
set -u
APP="${1:-}"
TAG="${2:-}"
case "$APP" in
    starfold) VAR=STARFOLD_TAG ;;
    paraclete) VAR=PARACLETE_TAG ;;
    *) APP= ;;
esac
if [ -z "$APP" ] || [ -z "$TAG" ]; then echo "usage: deploy-remote.sh <starfold|paraclete> <tag>"; exit 1; fi
REPO=renaiparagonic/renai-repo
cd /root/starfold || exit 1

OLD=$(sed -n "s/^$VAR=//p" .env)
echo "$APP running: ${OLD:-nothing yet}   deploying: $TAG"
if [ "$OLD" = "$TAG" ]; then echo "$TAG is already running."; rm -f compose.new.yaml; exit 0; fi

set_tag() {
    if grep -q "^$VAR=" .env; then
        sed -i "s/^$VAR=.*/$VAR=$1/" .env
    else
        [ -z "$(tail -c 1 .env)" ] || echo >> .env
        echo "$VAR=$1" >> .env
    fi
}

# Starfold: the app on its loopback port, then the public site through nginx.
# Paraclete: the container is running and has connected to Twitch's EventSub.
healthy() {
    local code n
    for n in $(seq 1 60); do
        if [ "$APP" = starfold ]; then
            code=$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:8081/ezra || true)
            if [ "$code" = 200 ]; then
                code=$(curl -s -o /dev/null -w '%{http_code}' https://renaiparagonic.live/ezra || true)
                [ "$code" = 200 ] && return 0
            fi
        elif [ -n "$(docker compose ps -q --status running paraclete)" ] \
            && docker compose logs --no-color paraclete | grep -q 'eventsub connected'; then
            return 0
        fi
        sleep 1
    done
    if [ "$APP" = starfold ]; then echo "health check: /ezra answered $code"
    else echo "health check: the bot isn't running or never logged 'eventsub connected'"; fi
    return 1
}

set_tag "$TAG"
if ! docker compose -f compose.new.yaml config -q; then
    echo "the new compose.yaml doesn't work here (see above); nothing changed"
    set_tag "$OLD"
    rm -f compose.new.yaml
    exit 1
fi
cp compose.yaml compose.prev.yaml
mv compose.new.yaml compose.yaml

if ! docker compose pull -q "$APP"; then
    echo "pull failed; nothing changed"
    set_tag "$OLD"
    mv compose.prev.yaml compose.yaml
    exit 1
fi
docker compose up -d "$APP"

if healthy; then
    echo "healthy on $TAG"
    if [ "$APP" = paraclete ]; then mine() { grep '^paraclete-'; }; else mine() { grep -v '^paraclete-'; }; fi
    docker images "$REPO" --format '{{.Tag}}' | mine | grep -vxE "$TAG|$OLD|initial-web" \
        | while read -r stale; do docker rmi -f "$REPO:$stale" >/dev/null && echo "removed old image $stale"; done
    docker image prune -f >/dev/null
    rm -f compose.prev.yaml
    exit 0
fi

echo "$TAG is not healthy. Its last log lines:"
docker compose logs --no-color --tail 30 "$APP"
if [ -z "$OLD" ]; then
    # Keep the new tag and compose file, so `docker compose run` works for auth:setup.
    docker compose stop "$APP"
    rm -f compose.prev.yaml
    echo "No previous $APP to roll back to, so it is stopped. If the log says there's no token,"
    echo "run auth:setup for each role (see the plan), then: docker compose up -d $APP"
    exit 1
fi
echo "rolling back to $OLD"
set_tag "$OLD"
mv compose.prev.yaml compose.yaml
docker compose up -d "$APP"
if healthy; then echo "rolled back: $OLD is running and healthy"; else echo "ROLLBACK ALSO UNHEALTHY: check the droplet now"; fi
exit 1
