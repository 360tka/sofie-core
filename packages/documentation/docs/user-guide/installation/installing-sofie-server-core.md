---
sidebar_position: 35
---

# Installing Sofie Core

Our **[Quick install guide](quick-install.md)** provides a quick and easy way of deploying the various pieces of software needed for a production-quality deployment of Sofie using `docker compose`. This section provides some more insights for users choosing to install Sofie via alternative methods.

The preferred way to install Sofie Core for production is using Docker via our officially published images inside Docker Hub: [https://hub.docker.com/u/sofietv](https://hub.docker.com/u/sofietv). Note that some of the images mentioned in this documentation are community-maintained and as such are not published by the `sofietv` Docker Hub organization.

More advanced ways of deploying Sofie are possible and actively used by Sofie users, including [Podman](https://podman.io/), [Kubernetes](https://kubernetes.io/), [Salt](https://saltproject.io/), [Ansible](https://github.com/ansible/ansible) among others. Any deployment system that uses [OCI App Containers](https://opencontainers.org/) should be suitable.

Sofie and it's Blueprint system is specifically built around the concept of Infrastructure-as-Code and Configuration-as-Code and we strongly advise using that methodology in production, rather than the manual route of using the User Interface for configuration.

:::tip
While Sofie is using cloud-native technologies, it's workloads do not follow typical patterns seen in cloud software. When optimizing Sofie performance for production, make sure not to optimize for the amount of operations per second, but rather for fastest response time on a single request.
:::

## Basic structure

On a foundational level, Sofie Core is a [Meteor](https://docs.meteor.com/), [Node.js](https://nodejs.org/) web application that uses [MongoDB](https://www.mongodb.com) for its data persistence.

Both the Sofie Gateways and User Agents using the Web User Interface connect to it via DDP, a WebSocket-based, Meteor-specific protocol. This protocol is used both for RPC and shared state synchronization.

## Optional: PostHog session replay and error tracking

Sofie Core can report browser session replays and errors (browser and server) to a [PostHog](https://posthog.com) instance. It is **disabled by default**; when `POSTHOG_KEY` is unset there is no SDK initialisation and no network traffic. All settings are read from the container environment at runtime (nothing is baked into the image), and the browser-safe subset is injected into the served `index.html`.

| Variable | Description |
| --- | --- |
| `POSTHOG_KEY` | Project token (`phc_…`). Unset or empty disables PostHog completely. |
| `POSTHOG_API_HOST` | Ingest URL reachable **from the browser**, e.g. `http://10.33.182.246:3020` (a LAN reverse proxy). Required when `POSTHOG_KEY` is set; if missing, PostHog is disabled and a warning is logged. |
| `POSTHOG_SERVER_API_HOST` | Optional ingest URL for the Node server SDK. Defaults to `POSTHOG_API_HOST`. |
| `POSTHOG_UI_HOST` | Optional PostHog UI URL, e.g. `https://eu.posthog.com` (passed as `ui_host`). |
| `POSTHOG_MASK_TEXT` | Set to `true` to mask all text in session replays. Default: text is recorded. |
| `POSTHOG_MASK_INPUTS` | Input values are masked in session replays by default. Set to `false` to record them too (debugging only: typed values such as login fields then leave the site). |
| `POSTHOG_ENVIRONMENT` | Optional free text, sent as the `environment` property on every event, e.g. `studio`. |

Use an `https://` URL for `POSTHOG_API_HOST` (and `POSTHOG_SERVER_API_HOST`) in production: replays and exceptions travel over that hop, and a plain-HTTP LAN proxy sends them in cleartext even if the proxy itself talks TLS upstream. The `http://` example is only suitable on a trusted, isolated network.

Unsetting `POSTHOG_KEY` (or changing `POSTHOG_MASK_TEXT` / `POSTHOG_MASK_INPUTS`) and restarting Core only affects newly loaded pages: browser tabs that were already open keep reporting with the old settings until reloaded. To restore masking or cut them off immediately, reload those tabs, or stop the ingest proxy (or revoke the project token).

Besides replays and exceptions, every Notification Center notice is sent as a `sofie_notification` event with its level, full text and source id. Replay masking does not apply to these events: notice texts can include rundown, playlist and NRCS names and backend error messages. Leave `POSTHOG_KEY` unset if that content must stay on site.

Every event carries `app: 'sofie-core'`. Autocapture is off; pageviews, replay and exceptions are captured.

### Source maps

The release workflow can upload webui source maps so stack traces are readable. Set the repository secrets `POSTHOG_SOURCEMAP_API_KEY` (personal API key with `error_tracking:write`) and `POSTHOG_PROJECT_ID`; if either is missing the step is skipped. The upload targets `https://eu.posthog.com` by default; for a self-hosted or US PostHog instance set the repository variable `POSTHOG_HOST` to its management URL (e.g. `https://us.posthog.com`). The release name is `sofie-core` and the version is the git commit sha. `.map` files are never included in the image. Other webui builds do not emit source maps unless `SOFIE_WEBUI_SOURCEMAPS=true` is set; if you set it, delete the `.map` files before serving the output through `SOFIE_WEBUI_DIR`.
