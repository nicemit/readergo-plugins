# NodeForge dashboard panel

Optional ReaderGo sidebar plugin that shows **one** NodeForge device at a time.

## What it does

1. Calls `GET {baseUrl}/api/devices` to fill the device picker.
2. Calls `GET {baseUrl}/api/devices/{id}` for the selected device.
3. Renders status, firmware, IP, RSSI, heap, uptime, and metadata.
4. Draws lightweight SVG graphs for RSSI, heap, and uptime from `telemetryHistory` (polls every 15s while a device is selected).

Default base URL: `http://localhost:3000` (NodeForge Next dashboard).

## Setup

1. Run the NodeForge dashboard (`cd dashboard && npm run dev` - port 3000).
2. Install this plugin from the ReaderGo catalog (or local catalog serve).
3. Open the **NodeForge** right-sidebar panel.
4. If needed, set the dashboard URL and click **Set**.
5. Pick a device.

CORS: NodeForge allows localhost origins in development. For a remote dashboard, set `CORS_ORIGINS` on the NodeForge server to include your ReaderGo origin.

## Id

`readergo.feature.nodeforge-dashboard`
