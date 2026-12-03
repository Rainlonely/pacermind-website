# Alibaba Cloud website deployment

## Automatic deployment

Pushes to **`codex/pacermind-3-atlas-editor-review-20261008`** run `.github/workflows/website-deploy.yml`. This is the branch already serving production; `main` is older and does not publish to Alibaba Cloud. Other branches and pull requests cannot trigger this workflow. When promoting the site to another production branch, update both the workflow filter and the root-owned receiver's branch allowlist deliberately.

The workflow runs JavaScript syntax, static assets, 20 core plan tests, schema checks, deployment safety tests, and the Chromium browser/form checks before packaging. Only committed public files are included. It skips superseded pushes and serializes deployments; an in-progress release is never cancelled by a newer push.

After checks, the runner requests an inventory of SHA256 hashes from the active release over the pinned SSH connection. It compares those hashes with the complete target Git tree. The upload contains a full target manifest, the revision marker and the contents of added or modified public files. This also catches up changes from skipped or failed releases. A daily run can update the route map, diary month, summary, totals and map posters together. The receiver verifies and hard-links matching immutable files into a fresh release directory. Paths absent from the target manifest are omitted. A stale base or hash mismatch aborts activation. Re-running the workflow obtains a fresh inventory. For initial provisioning, the packager and receiver still support a full archive.

A dedicated `pacermind-web-deploy` account receives the archive through a forced SSH command on **port 2222**. The existing management SSH port 22 remains restricted to its original fixed source IPs; GitHub-hosted runners cannot use that management port. GitHub has a separate key (`WEBSITE_DEPLOY_KEY`) and a trusted pinned host key (`WEBSITE_KNOWN_HOSTS`); no root SSH key or cloud API credential is given to Actions. The account has no sudo rights. Its home/authorized-keys file and `/usr/local/lib/pacermind-website/receive.py` are root-owned. SSH forwarding, PTYs and arbitrary commands are disabled for this key. The receiver runs at lower CPU/I/O priority and can write only the website's `auto` tree.

The deployment listener is a separate `pacermind-website-deploy-ssh.service`, configured by `sshd-deploy.conf` and `pacermind-website-deploy-ssh.service` in this directory. It accepts only the deployment account and public-key authentication; root login, passwords and forwarding are disabled. The account has an unusable `*` password hash. PAM is disabled on this dedicated listener so session children remain inside its verified cgroup, capped at 25% of one CPU, 256 MiB and 32 tasks. Its filesystem sandbox is read-only except for the automatic website tree and its own runtime directory. The original SSH daemon and Nginx are unchanged.

One additional ECS security-group ingress rule allows TCP 2222 for this listener; that security group contains only the target instance. Existing ingress rules, including port 22 restrictions, were preserved. No cloud API credential is stored in GitHub. The rule is backed up in the automation evidence directory. To disable automation, remove the dedicated authorized key/GitHub secrets, stop and disable only this listener, and revoke only its TCP 2222 ingress rule.

Server layout:

- `/var/www/pacermind-website/current` is a root-owned link to `auto/current`.
- `auto/current` atomically points to `auto/releases/<workflow-run-number>-<commit-prefix>` relative to `auto/`.
- `auto/state.json` records the successful commit, run number and previous release. A lower run number cannot overwrite a newer deployment; retries of the same successful run are safe.
- `https://pacermind.xyz/deployment.json` exposes the deployed commit, branch and run number for verification.
- The last five automatic releases and the initial manual releases are retained. Uploaded archives and incomplete staging directories are temporary.

The receiver limits compressed and expanded archive size, rejects paths outside the public-file allowlist, rejects links and duplicate entries, verifies every SHA256 hash and the filing footer, then switches the symlink. HTTPS checks use production Host/SNI over loopback with normal certificate validation. Failed checks automatically restore the previous symlink without advancing successful deployment state. The workflow also checks the public HTTPS revision after publishing.

**Content deployments never reload/restart Nginx, modify Nginx configs, change DNS, renew certificates, restart containers or touch the AI/OAuth/merchant services.** Nginx, SSH listener, systemd or receiver changes in Git are not installed by this workflow; they require a separate operator action. Keep the workflow name/file stable so its run-number sequence remains monotonic.

Automation setup evidence and the pre-change service/config baseline are stored at `/var/www/pacermind-website/deployments/automation-20261026` (root only). The initial manual site remained active while the account and pipeline were being configured.

## Initial public cutover — 2026-10-26

- Website: https://pacermind.xyz; HTTP and https://www.pacermind.xyz redirect to the HTTPS apex, preserving paths and queries.
- Website filing: **沪ICP备2025147756号-3**, supplied by the owner on 2026-10-26. All five page footers display the number and link to `https://beian.miit.gov.cn/`.
- SSH host: `pacermind-plan-cn` (`101.132.63.172`, Shanghai).
- Source: `289804843a622fc6073f33376345f7bae7cb8873`, branch `codex/pacermind-3-atlas-editor-review-20261008`, plus the five footer additions captured in the deployment's `footer.patch`.
- Release at initial cutover: `/var/www/pacermind-website/releases/20261026-2898048-icp` (retained).
- Public root: `/var/www/pacermind-website/current`; now routed through the automatic deployment symlink above.
- Previous release: `releases/20261015-2898048`, retained for rollback.
- Deployment evidence: `/var/www/pacermind-website/deployments/20261026-2898048-icp` (root only). Includes the SHA256 manifest, source description, footer patch, DNS snapshots and original Nginx checksums.
- Public Nginx configuration: `/etc/nginx/sites-available/pacermind.xyz`, linked from `sites-enabled`. Source: `nginx-public.conf` beside this file.
- Private preview: `/etc/nginx/sites-available/pacermind-website-preview`, listening only on `127.0.0.1:4180`. Source: `nginx-preview.conf`.

Only HTML, browser JS/MJS, assets, favicon, robots.txt and sitemap.xml are deployed. Git metadata, deployment scripts, fixtures, device-sync tools and repository documentation are excluded. No npm runtime or application process is installed on the server. Public pages revalidate caches and have no preview noindex header. Both virtual hosts explicitly serve `.mjs` as JavaScript.

The homepage design alternatives discussed on 2026-10-19 were not part of this release.

## HTTPS and renewal

- Certificate covers `pacermind.xyz` and `www.pacermind.xyz`.
- Certificate path: `/etc/letsencrypt/live/pacermind.xyz/fullchain.pem`; private key stays on the server.
- Initial expiry: 2027-01-24. Check the live certificate for its current expiry after renewal.
- Initial issuance used temporary DNS-01 TXT records; those records were removed after issuance.
- Automatic renewal now uses HTTP-01 webroot `/var/www/pacermind-website/acme` through the existing enabled `certbot.timer`.
- The port 80 virtual host serves `/.well-known/acme-challenge/` directly before the HTTPS redirect.
- The renewal configuration `/etc/letsencrypt/renewal/pacermind.xyz.conf` uses `authenticator = webroot` with the deploy hook `nginx -t && systemctl reload nginx`.
- `certbot reconfigure --cert-name pacermind.xyz --webroot -w /var/www/pacermind-website/acme --preferred-challenges http --deploy-hook 'nginx -t && systemctl reload nginx' --run-deploy-hooks --non-interactive` passed its simulated renewal and saved the configuration.

Do not stop Nginx for certificate renewal. Existing OAuth Nginx protocol-option warnings were present before this deployment; configuration validation succeeds, and unrelated virtual hosts were left intact.

## DNS

The cutover changed only the website records:

| Record | Current value/state | Previous value/state |
| --- | --- | --- |
| `@` A | `101.132.63.172` | `185.199.108.153` |
| `www` CNAME | `pacermind.xyz` | `rainlonely.github.io` |
| Four `@` AAAA records | Disabled | Enabled, `2606:50c0:8000::153` through `2606:50c0:8003::153` |

TTL remains 600 seconds. Old AAAA records are retained but disabled because this release has no verified public IPv6 endpoint. The `oauth`, `plan-cn` and Google verification TXT records are unchanged. GitHub Pages was retained as a rollback destination; propagation can temporarily serve the previous site from cached records.

## Verification

Before cutover, HTTPS was verified against the new IP using `curl --resolve` without bypassing certificate validation. After cutover, normal DNS access from the Mac and the server returned the new homepage with exactly matching SHA256 hashes; `www` and HTTP redirected correctly.

- Static asset checks and `git diff --check` passed.
- All 112 files served by Nginx matched the release manifest.
- All five pages passed production-origin Chromium checks at 375px: valid HTTPS, visible correct filing link, no horizontal overflow, and no page errors. Planner modules and notes loaded successfully.
- The original private release also passed 20 core tests, independent plan-schema checks, 23 browser scenarios and 24 Chromium form-control cases. Those broader tests were not repeated for this footer-only content change.
- Existing Nginx config checksums matched the pre-cutover baseline. Nginx and AI main PIDs and Docker container IDs were unchanged. Prod/UAT AI and OAuth health checks remained healthy; merchant, familywu and zgp response statuses matched the baseline.
- Production Mapbox interaction, Safari, Android distribution and actual App clipboard import are not established by the cutover smoke checks.

## Private preview

```sh
ssh -N -o ExitOnForwardFailure=yes \
  -L 127.0.0.1:4180:127.0.0.1:4180 pacermind-plan-cn
```

Open `http://127.0.0.1:4180/` while the tunnel runs. The preview uses the same active release, but sends `X-Robots-Tag: noindex, nofollow`. Mapbox's production origin restrictions still apply to localhost.

## Manual release procedure

Normal updates only need a push to the production branch above. The following remains an operator-only recovery procedure; after automation setup, use `auto/current` for content switches and preserve the root-owned outer link.

1. Run the checks listed in the repository README and REVIEW-3.0.md.
2. Package only public files from the chosen source revision. Retain meaningful file modification times, and store the source revision, any local patch and SHA256 manifest outside the public root.
3. Upload to a new release directory and verify all hashes before activation. Keep the previous release.
4. Create a new symlink beside `current`, then atomically rename it over `current` using `mv -Tf`. Content-only releases do not need a Nginx reload.
5. Check the public homepage, planner, notes, legal pages, scripts, images and filing links. Confirm existing services remain healthy.

For Nginx changes, back up the website configuration and run `nginx -t` before a graceful `systemctl reload nginx`. Wait for the new worker configuration to become active before evaluating readiness; initial requests immediately after reload can still hit the old virtual-host/certificate configuration. Do not bypass certificate validation. Restore the website configuration and release if readiness checks fail.

The journey-publishing script now defaults to the production branch above and uses a disposable checkout fetched from that remote branch. A local scheduled task reads Rain’s Duo on weekdays at 12:00 Asia/Shanghai and publishes only meaningful data/note changes. It uses `/Users/brorain/.local/share/pacermind-website-sync/venv/bin/python` with Pillow. Device errors leave the website untouched; raw databases are temporary. Pushes to the older `main` still do not replace the live site.

## Rollback

For a durable content rollback, revert the unwanted website commit on the production branch and push: the normal checks publish that revert as a new release. For immediate operator recovery, atomically point `auto/current` to the verified previous target recorded in `auto/state.json`; leave the root-owned outer `current` link intact. The automatic receiver restores its previous target itself if deployment health checks fail. Keep the HTTPS certificate and valid website virtual host in place.

For a complete hosting rollback, restore the website DNS values and statuses from `dns-before.json`: old GitHub A, old `www` CNAME and the four enabled GitHub AAAA records. Leave unrelated records unchanged. Keep the Alibaba Cloud site running during the DNS TTL window. Disable only `/etc/nginx/sites-enabled/pacermind.xyz` after traffic has returned to the verified old host; validate Nginx and reload gracefully. Never replace other virtual hosts, restart Docker or restart AI services.

The original private release lacks the new filing footer, so restoring that content is a temporary operational recovery step, not the desired steady state.

## Multilingual website / optional country lookup (not installed)

The multilingual work uses local translation catalogs in `assets/locales/` and a
footer with independent country/region and language controls. A saved choice wins;
otherwise the browser language renders immediately and a same-origin `/api/region`
lookup may select a country default. Lookup timeout/failure preserves the browser
language. User input prevents a late automatic lookup from changing an editor.
Chinese scripts are separate (`zh-Hans`, `zh-Hant`); Portuguese shares translated
copy, with Brazilian/Portuguese number/date formatting and storefronts.

Static content alone supports all languages and manual selection. IP detection
requires a separately installed service; the existing deployment workflow does
**not** install it or change Nginx. No production setup has been performed for this
feature. The prepared files are `region-server.py`, `nginx-region.conf`, and
`pacermind-website-region.service`.

When separately deploying the service, an operator must:

1. Supply a licensed, current MMDB country database, e.g. GeoLite2-Country, at
   `/var/lib/GeoIP/GeoLite2-Country.mmdb` (readable by the service). Follow its
   provider's license, attribution and update requirements; no database, account,
   license key or automatic download is bundled here.
2. Create `/opt/pacermind-website-region` as a Python venv and install `maxminddb`.
   Install the script root-owned under `/usr/local/lib/pacermind-website/` and the
   systemd unit under `/etc/systemd/system/`. It binds only 127.0.0.1:4181 and does
   not log requests or contact external services. A missing database returns null.
3. Back up the website Nginx configuration. Include the supplied location snippet
   inside **only** the apex HTTPS server block. Its X-Real-IP header is overwritten
   from the direct connection, never trusted from the caller. If a proxy/CDN is
   introduced later, configure trusted proxy addresses separately first.
4. Start the dedicated unit, run `nginx -t`, and reload Nginx only after approval.
   Verify no-store JSON, spoofed forwarding headers, IPv4/IPv6, missing database,
   and browser fallback. No DNS or other service changes are needed.

Remove the optional location and stop the dedicated unit to disable IP selection;
static language controls remain functional. A database update needs a service
restart to reopen the MMDB. Keep updates and licensing outside public Git.

Implementation references: [Nginx proxy headers](https://nginx.org/en/docs/http/ngx_http_proxy_module.html#proxy_set_header),
[MaxMind Python reader](https://github.com/maxmind/MaxMind-DB-Reader-python).
