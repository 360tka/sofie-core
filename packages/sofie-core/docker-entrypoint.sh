#!/bin/sh

# Run in production mode, unless it has been overridden
export NODE_ENV="${NODE_ENV:-production}"

# Start the server. exec so node becomes PID 1 and receives SIGTERM (lets the PostHog drain run)
cd /opt/core/packages/sofie-core
exec node dist/main.js
