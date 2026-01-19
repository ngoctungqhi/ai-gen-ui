#!/bin/bash
set -e

# Install dependencies if node_modules doesn't exist
if [ ! -d "node_modules" ]; then
    echo "Installing dependencies..."
    npm install
fi

# Start the dev server
echo "Starting dev server..."
exec npm run dev -- --host 0.0.0.0
