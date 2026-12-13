# Testing on a phone

How to try a local Ashteki server (`npm start` and `npm run game`) on a real phone.

Two browser features only work on HTTPS pages or on `localhost`: installing the site as an app
(the web app manifest) and keeping the screen on during a game (the Screen Wake Lock API). The
first method below gives the phone a `localhost` address, so everything works. The second uses
your computer's network address, so those two features don't, but anything else can be tested.

## Android: USB port forwarding (recommended)

The phone opens `http://localhost:4000` and Chrome sends it through the USB cable to your
computer. Nothing on the computer needs to change.

1. On the phone, turn on Developer options and USB debugging, then connect it by USB.
2. On the computer, open `chrome://inspect/#devices` in Chrome and allow the phone when it asks.
3. Click **Port forwarding** and add two rules:
    - `4000` → `localhost:4000` (the lobby)
    - the game node's port → `localhost:` the same port. This is `gameNode.socketioPort`: 9500 in
      `config/default.json5`, unless `config/local.json5` changes it.
4. Tick **Enable port forwarding**, then open `http://localhost:4000` in Chrome on the phone.

The phone's pages can be inspected from the same `chrome://inspect` page, with the console and
network tabs, which helps when something only goes wrong on the phone.

## Any phone: over your network

1. Find your computer's address on the network: `ipconfig` (the IPv4 address, e.g.
   `192.168.1.20`).
2. Start the lobby with live reload off (see below). It already listens on every network
   interface. In PowerShell:

    ```powershell
    $env:LIVE_RELOAD = '0'; npm start
    ```

3. Start the game node with its address set, so the lobby sends browsers there instead of to
   `localhost`. In PowerShell:

    ```powershell
    $env:GAMENODE_HOST = '192.168.1.20'; npm run game
    ```

4. Let Windows Firewall allow Node on ports 4000 and the game node's port (see above).
5. On the phone, open `http://192.168.1.20:4000`.

### Why live reload is off

Vite's live reload keeps a socket open to the dev server, and reloads the whole page whenever that
socket drops and comes back. Phones close it every time the browser goes into the background, so
with live reload on, the page goes black and reloads each time you switch back to it. That hides
how the site really behaves (production has no live reload), including the reconnect checks below.
`LIVE_RELOAD=0` turns the socket off, so reload the page by hand after changing the client. The
browser console then shows a `[vite] failed to connect to websocket` error, which is expected.

Use it with USB port forwarding too, when testing what happens on switching apps.

## Trying the installed app

- **Android (Chrome):** menu → **Add to Home screen** or **Install app**. It opens full screen.
- **iPhone (Safari):** Share → **Add to Home Screen**. Safari only installs over HTTPS, so try this
  on ashteki.com once a release is out.

## Checks worth making

- Lock the phone or switch apps for a minute during a game, then come back. The game should
  reconnect within a few seconds and show the current state.
- Turn Wi-Fi off and on during a game. The opponent shouldn't see repeated "failed to connect"
  messages.
- During a game the screen shouldn't dim (only with port forwarding, or on ashteki.com).
