# Relay Restricted 1.6.1 for Windows x64

An independent desktop client for Apache Guacamole 1.6 with Dex single sign-on.
This is a separate, unsigned build. Follow your organization's software policy.
Have IT verify the archive and secure its installation folder before using
confidential data. Do not override Windows or company security warnings.

## First launch

1. Extract the entire ZIP into a fresh, trusted folder. If IT supplied an
   approved-servers.json file beside your previous Relay.exe, have IT place
   the same managed file beside the new executable before opening Relay.exe.
   The window should say Relay Restricted and show Approved servers.
2. Enter your normal Guacamole web address, including its application path,
   for example https://gateway.example.org/guacamole . Omit the query string,
   login tokens and anything beginning with a hash sign.
3. Under Dex and other sign-in servers, enter each IT-approved HTTPS origin
   on a separate line. For a Dex page at https://dex.example.org/dex/auth
   enter https://dex.example.org only. Include the port if it is nonstandard.
   Leave blank if everything runs at the Guacamole origin. Never paste a
   password, temporary login link or client secret into either field.
4. Select Review servers. Confirm the addresses match IT's list. Select
   Approve servers and then Sign in with Dex. Verify the sign-in window's
   host before entering credentials. Select the connection you want.
5. To change a personal list, sign out and choose Edit approved servers.
   If something is blocked, confirm the required origins with IT. Do not
   approve an unfamiliar domain just to complete login.

## If the login window is blank

Close the sign-in window or wait for the blank-page check. Relay can show
blocked HTTPS origins without URL paths, cookies or query strings. Some blocked
resources may be optional. Confirm which origins are needed with IT.

Keep Guacamole, Dex and your identity provider in the existing fields. Choose
Edit approved servers and put only verified static content origins under
Sign-in file servers, one HTTPS origin per line. Choose Review servers, confirm
the list and retry. The optional managed JSON key is "signInAssets", an array
of HTTPS origins. Earlier settings work unchanged with an empty file list.

During sign-in these extra hosts may serve GET requests for scripts, styles,
images and fonts. Relay blocks page navigation, form submission, fetch and
WebSocket access to these hosts and removes Cookie, Authorization and Referer
headers from file requests. They still see request URLs and network metadata.
Scripts from a trusted host can access the login page. Never approve an unknown
host or add a wildcard. Relay does not automatically authorize any host.

If a browser works and Relay shows no missing file servers, check with IT
whether the provider requires a managed browser or a different MFA flow.
Signing in to Guacamole in Chrome does not sign Relay Desktop in. The Dex
redirect currently returns to the Guacamole web client in the same browser.
Relay uses its own isolated sign-in window. An external browser sign-in for
Relay would require an approved integration that returns a one-time login
result to the desktop app. Do not paste browser cookies, tokens or redirect
URLs into Relay.

## If a sign-in redirect is blocked

The error now shows the blocked HTTPS origin without its path, query or
fragment. Confirm the displayed host and port with IT. If approved, select
Edit approved servers and add the origin on its own line. Keep the other
approved addresses. Select Review servers and confirm. If Managed by IT
appears, ask IT to update the managed file and restart Relay. Never send
a full login redirect to support. It can include temporary login secrets.

For a Dex authorization URL ending in /auth, use its HTTPS origin. An
address ending in /keys is generally accessed by the Guacamole server.
Only add it if the desktop sign-in flow requires that host and IT confirms it.
For an HTTP redirect, ask IT to correct the service or proxy configuration.

When upgrading, use a fresh folder. Personal settings carry over. For managed
installs IT should deploy the approved-servers.json beside the new executable
before first launch, with the same folder protections as before.

## Open multiple sessions by region

After sign-in, select All regions to filter by a Guacamole folder. A parent
folder includes its subfolders. Search matches the folder path, connection
name, data source and protocol. Expand or collapse a folder with its heading.
Ungrouped means the connection is at the root. Folder unavailable means Relay
could not match the connection to a readable folder. It never guesses a
region from a hostname or queries a location service.

Select a connection, then use + New session in the top bar to open another.
On compact windows this button is a plus sign. Click a session tab to return
to it. Scroll the tabs to reach additional sessions. The tooltip shows the
full folder path. Opening the same name again adds a number. Your Guacamole
and remote host session limits still apply. A second login may displace the
first if the server allows only one session.

Each tab keeps its own tunnel, open files, transfers and remote clipboard.
Windows has one shared local clipboard. Confirm the active session before
pasting, uploading, or saving a file. Close a session with its top-row X.
Closing the last tab returns to the picker. Use Sign out to end the account
session. Settings also offers sign-out for all tabs. Active saves and
transfers must complete first. Save unsaved edits before disconnecting.

## Session tools in 1.6.0

Open Tools beside Settings. On narrow windows look for the Session tools
icon next to the gear. All features use existing Guacamole permissions.

- Split view. Click the two-column icon to pair two open sessions, or choose
  the other session in Tools. With one session open, pick a second connection.
  Click inside a pane to focus it. A colored top border marks the active
  pane. Keyboard input goes to the focused display or editor. The header
  and its Files and Clipboard buttons follow the active session. Selecting
  a third session replaces the active pane. Exit split view keeps both
  sessions connected.
- Duplicate session opens a separate tunnel to the same connection. The
  remote host can limit concurrent sessions or disconnect the first login.
  Unsaved work and file selections stay in the original tab.
- Tab color marks the current tab and pane. On SSH connections Terminal theme
  offers Original, Amber, Green phosphor, Light and High contrast. These
  are local display filters and may change the appearance of colored text.
  Both settings last until the tab closes.
- Favorites. Click a star beside a connection. Use Favorites above the
  regional list to show starred connections you still have access to.
- Bookmarks. Browse to a folder in Remote files, select Bookmarks, then
  Bookmark this folder. Select its path to return there. Bookmarks belong
  to the connection and drive name. Drives with the same name are distinguished
  by their order. Confirm the location if server drive mappings change.
- Command snippets. Use Tools or the SSH toolbar. Save a named single line.
  Review the command and destination, then choose Send to remote clipboard.
  This replaces the remote clipboard. Verify the text after pasting at an
  empty prompt before pressing Enter. Clipboard restrictions still apply.
  Never save credentials, tokens or confidential file content in snippets.
- Batch download. In Remote files choose Select files or Ctrl-click a file.
  Select up to 100 individual files in one folder. Select page replaces
  the selection with files on that page. Click Download, pick a trusted local
  folder and confirm. Names must be unique and Windows-compatible. Some
  extensions require individual download. Relay transfers files in sequence
  and reports conflicts under Transfers. Existing files are never overwritten
  by a batch. A failed write can leave a partial file. Check before retrying.
- Compare files. Open two text files on the same session and drive, then
  select Compare files in Tools or the toolbar. For an edited file the
  saved version is also available. Compare uses the in-memory text, including
  unsaved changes. It ignores line ending style and UTF-8 markers. Changes
  are grouped by line. The arrows jump between changes. Up to 100,000
  combined lines are supported. Larger edits can use approximate alignment.
  End a linked local edit before comparing that file.

## Local storage of saved items

Each favorite contains the data source and connection identifier.
On Windows, Relay uses Electron safeStorage to encrypt your favorites,
bookmarks and saved snippets under the Windows user account. The library
is scoped by gateway, data source and username. It persists across sign-outs
in %APPDATA%\Relay Restricted\library-*.bin. Remove individual items from
their respective lists. Windows account protection does not isolate data
from other applications running as the same user. Follow company policy
on profile backup or roaming. If protection is unavailable or saved items
cannot be unlocked, these features work in memory only until sign-out.
Relay does not sync these items to a cloud service.

## SSH terminal and RDP desktop

Select a connection to open its live display. Click inside the display to
use your keyboard. Use Expand workspace in the upper right to get more room.
Use Files to show or hide the file pane. Opening a text file switches to the
editor. Click the pinned SSH Terminal or RDP Desktop tab to return to the same
session. If the protocol is unavailable the tab reads Remote session.

The display works without file sharing. If it does not appear, try the same
connection in your usual Guacamole browser tab. If that works, check with IT
that your gateway permits the Guacamole WebSocket tunnel used by Relay.
Reconnect starts a new connection and may end the existing remote session.
Use the circular arrow beside Expand workspace to reconnect manually.

Relay waits for a display size and a Guacamole sync before enabling input.
If traffic from an open tunnel stops for five seconds, Relay pauses keyboard,
mouse and clipboard input. It resumes on the same tunnel when traffic returns.
After 30 seconds without a response, the tunnel times out. Reconnect is
manual to avoid duplicate sessions. A server that still answers pings can
have a stalled desktop. Check the same connection in Guacamole in that case.
For an additional remote sign-in prompt, use the Guacamole browser client.
When asking IT for help, give only the stage and numeric error code. Do not
send a session URL, token, password or screenshot containing company data.

## Right-click in Remote files

Right-click a file, a folder or empty space in the Remote files pane.
The three-dot button opens actions for the current folder. The remote
desktop and terminal still handle their own right-clicks.

- New file opens a draft in Relay. Press Ctrl+S to write it to the VM.
  New file and Upload files target the selected folder when you right-click
  a folder, otherwise they use the current folder.
- New folder opens instructions for the remote session. Standard Guacamole
  file streams cannot create directories. In RDP, open the matching location
  on the shared drive in remote Explorer, press Ctrl+Shift+N and enter the
  name. In SSH, verify the path and run mkdir at an empty shell prompt.
  Relay offers a command only when the share has an absolute, simple path.
  Check that the SSH shell and SFTP root match. Otherwise create the folder
  manually at the correct location. Sending to the remote clipboard replaces
  that clipboard's contents and does not execute the command. Click Check
  folder to refresh the listing and confirm the directory exists.
- Copy path puts the path relative to the Guacamole drive root on your local
  clipboard. Avoid clipboard sync or history for sensitive names.

## Delete, rename and duplicate

Right-click an item in Remote files and choose Delete or Rename. With focus
on the item's name you can also use Delete or F2. These open a review dialog.
Check the session, drive and path. Close any editor tabs for affected files.
Relay checks the remote folder and rejects name conflicts and deletion of
folders it sees are non-empty. The checks apply to the active drive and
session. Check for changes made by other sessions or users.

Guacamole file streams do not expose delete or rename operations. Choose
Continue in session and complete the change on the remote host.

- SSH with Linux. Verify that the terminal is connected to the same host
  and filesystem as SFTP. Check the full command shown. With a simple
  absolute path, Send command to remote clipboard replaces the clipboard
  contents. If remote paste is allowed, use Ctrl+Shift+V at an empty prompt
  and verify the actual text before pressing Enter. File removal prompts
  for confirmation. Folder removal uses rmdir for an empty directory.
  Rename uses GNU mv with no overwrite. For other shells or paths, use
  the host's file manager or your own approved commands.
- RDP. Open the matching shared folder in remote Windows File Explorer.
  Check the full name and extension. Use F2 to rename or Delete to remove
  the item. Verify a folder is empty before removing it. A redirected drive
  may bypass the Recycle Bin. If the drive is SFTP, use the matching host
  and location instead.
- Click Check deletion or Check rename. Relay reads a new directory listing
  and checks whether the old name is absent and any expected new name has
  the matching type. It cannot prove who changed the item or recover it.
  Dismissing the instructions does not undo remote changes.

Duplicate text file reads the saved remote version into a new UTF-8 draft
up to 2 MiB. It does not include unsaved editor changes. Use Ctrl+S to write
and verify the copy. Copy name puts only the final name on the local clipboard.

## If SFTP cannot create your file

The top level of a Guacamole SFTP drive may be read-only. In SSH, run
echo "$HOME" to see your home directory. The shared drive may start there
or expose a different root. Choose an existing writable folder on that drive.

1. In New file, choose Change folder. Browse the folders, check the path,
   enter a filename, then choose Open in editor. Press Ctrl+S to save.
2. If SFTP refuses a new draft, choose Change destination in the editor.
   Select Change folder, browse to a writable location and choose Use
   destination. Press Ctrl+S again. This keeps the text in the current tab.
   A new draft cannot replace a file found in the destination listing.
3. If no writable location is visible, ask IT to confirm which shared folder
   your SFTP account can write to and whether uploads are enabled. A generic
   open failure can also mean an invalid name, an inaccessible folder or a
   server storage problem. Relay cannot grant write permission.

Drafts are in memory only. Keep an approved copy before closing, reconnecting
or installing a new version. Saving is still subject to server permissions.

## Edit a VM file in a local Windows editor

Use this only if company policy permits temporary local copies and the
installed editor is approved. The built-in editor works in memory. Guacamole
must expose the file through SFTP or an RDP shared drive.

1. Right-click a text file and choose Open in local editor. Save pending
   changes in Relay first. Choose Notepad, VS Code or Choose editor to
   browse to a trusted installed editor's .exe on the local computer.
   Check the executable path and confirm Open local copy. Relay remembers
   the most recent choice until sign-out.
2. Save the same temporary file in UTF-8. A separate Save As copy will not
   sync. Relay checks for edits about once a second while the linked file
   panel is open. Use Review edit after switching to the remote display.
3. Review the destination and changes. The left column shows the last verified
   VM copy in red. The right shows local changes in green. Stronger shading
   marks the changed portion of a line. Use arrows to jump between changes.
   Line ending and UTF-8 marker differences appear above the columns.
   Above 100,000 combined lines, review in your editor instead.
   Choose Save to VM and confirm.
   Relay checks the remote original and the local version, then verifies
   the upload. If the remote original changed, Relay blocks the upload.
   Keep an approved copy and compare versions before retrying. Writes are
   not atomic.
4. Close the file in your editor. Choose End edit in Relay to remove the
   temporary working file. Unsaved local changes can be lost.

One linked file per session is supported. Use individual UTF-8 text files
up to 2 MiB with Windows-compatible names. End the edit before switching
drives, reconnecting or signing out.

Every external editor runs outside Relay's network restrictions. Other
editors can use plugins, telemetry, cloud sync, backups or file history.
Relay passes the working file path directly to the selected executable.
For Code.exe only, Relay also requests a fresh profile with extensions,
telemetry, updates, AI features and local history disabled. Editor behavior
and policy can override these settings.

Relay uses Relay-edit-* and Relay-Code-* directories under Windows Temp.
It attempts to remove the working file at End edit and the VS Code profile
on process exit. Crashes, locks, editor backups and application history can
leave data behind. Check any cleanup warning. Ordinary deletion cannot
guarantee secure erasure. Use an approved encrypted device.

## File loading

Folders show 100 entries per page. Search covers the entire listing. Loading
shows the received byte count and can be cancelled. Data still travels over
the approved Guacamole tunnel. Latency, file size and remote storage affect
opening time. There is no persistent cache of remote file contents in Relay.

## RDP file transfer

Open Files and look for the name of the drive shared by Guacamole. If several
drives are available, choose one from the list. Each keeps its own current
folder and editor tabs in memory. A dot indicates unsaved changes.

In the Windows session, open File Explorer → This PC. Copy files to the
redirected Guacamole drive. In Relay, refresh the folder to download or edit
those files. In the other direction, upload files in Relay and open them on
the redirected drive in Windows. The shared drive may be persistent storage
on the Guacamole server. Follow your organization's rules for sensitive files.

On servers with the special Download folder, a file sent from RDP can appear
as an incoming offer. Accept with Save as or decline within 30 seconds. Save
only expected files from trusted sources. Relay accepts one incoming offer
at a time per session and asks for a local save destination. If an offer
expires, copy to an ordinary shared folder and use Relay's Download button.

If there is no shared drive, ask IT about Guacamole RDP drive redirection
or SFTP for that connection. A redirected drive does not provide access
to arbitrary files on the remote C drive. SFTP is a separate filesystem.
Server-side upload and download restrictions still apply.

## Files and clipboard

- For files, SSH needs SFTP and RDP needs SFTP or a redirected drive. Relay shows only
  the filesystems your administrator has enabled. WebSocket upgrades and
  a trusted HTTPS certificate are required. No Guacamole changes are made.
- Drop files into the window or use Upload files. Hover over a file for
  Download. The editor's download button saves the current buffer.
- Edit UTF-8 files up to 2 MiB. Ctrl+S checks for changes before saving and
  reads back the result. Writes are not atomic. Keep backups and avoid
  simultaneous edits. Downloads are buffered in memory up to 256 MiB.
- Clipboard exchange with Windows is manual. Remote clipboard text can
  arrive in Relay's memory. Paste local, Send remote and Copy local are
  separate actions. Use the session's paste command to paste remotely.
  OS clipboard history and cloud sync are controlled by Windows. Avoid
  copying secrets. Oversized clipboard text is discarded or rejected.
- Use Settings → Disconnect and sign out. If Relay cannot confirm server
  revocation, request session termination from IT. Closing the app abruptly
  may leave a session active. Dex and other applications have separate
  sessions.

## IT deployment

Copy approved-servers.example.json to approved-servers.json beside Relay.exe
and replace both example values before starting Relay. Set identityProviders
to [] when no other origin is required. This file overrides personal settings
and disables editing in the UI. Invalid settings stop startup. Protect the
folder and its contents against unauthorized modification or removal.
Without that file, the user can approve a personal list. Relay stores the personal
server list in
%APPDATA%\Relay Restricted\approved-servers.json. Treat hostnames as sensitive.
Saved items use the separate encrypted library described above.

## Network and privacy boundaries

- Relay blocks network requests by default. During interactive sign-in the
  login window can contact the approved HTTPS sign-in origins, including all paths
  on those origins. Select only trusted ones. Other origins, plaintext HTTP
  and wildcard configuration are blocked. Third-party MFA pages, resources,
  or sign-in providers requiring pop-ups may not work.
- Relay's own API requests are limited to Guacamole authentication, listing
  connections and folders, and revoking a session. At sign-in, Relay reads
  connectionGroups/ROOT/tree for each data source on that same server.
  Only connections from the authorized connection list are shown.
  The remote display, input, files and
  clipboard use the configured Guacamole WSS tunnel. The connection list uses
  the Guacamole-Token header. Guacamole still places the session token in
  the tunnel query and sign-out path. Redact these in server and proxy logs.
- Relay uses temporary in-memory browser sessions and does not intentionally
  save passwords, session tokens or built-in editor buffers. Local editor
  copies and downloads are explicit exceptions for file data. There is no analytics,
  updater, external dictionary download or crash upload service configured.
  Update the app manually. Local downloads, clipboard history, OS paging,
  diagnostic dumps, remote storage and server logging are separate.
- This is an application-level restriction. IT should enforce outbound rules
  at the firewall or proxy for stronger guarantees. DNS, TLS infrastructure,
  the OS, a configured proxy, approved providers, the remote computer and
  server-side forwarding or recording are outside Relay's control. The
  unsigned program and its scripts can be replaced by anyone with write
  access to the installation. Use IT-controlled distribution and access
  controls. No claim of Windows certification or zero data leakage is made.

## Validation and source

Version 1.6.1 passed 61 automated tests. A simulated editor and Guacamole
fixture on Linux exercised highlighted local edits, cancellation, repeat
saves, verification and cleanup. Windows and company servers were not tested.

Version 1.6.0 passed 58 automated tests. Linux Electron with a local protocol
fixture exercised paired SSH and RDP displays, independent drafts and input,
favorites, bookmarks, snippets, color, theme, duplication, file comparison,
multi-file downloads with an existing filename, and earlier file operations.
Tests simulated the Windows encryption provider and folder picker. The
Windows runtime and your company gateway have not been tested.

Version 1.5.0 passed 51 automated tests. Linux Electron and a local protocol
fixture exercised menu actions, keyboard review dialogs, SSH clipboard
handling, RDP instructions, non-empty folders, open-file guards, collisions,
directory listing checks, text duplication and saving drafts. Remote changes
were simulated. No real VM files were deleted or renamed. The Windows runtime
and company infrastructure were not tested.

Version 1.4.1 passed 44 automated tests. Linux Electron was tested against a
local Guacamole protocol fixture simulating a denied SFTP write at the top
level, moving the draft to a writable home folder, verified saving, empty
file creation and a duplicate filename. Windows and the company server were
not used for these tests.

Version 1.4.0 passed 40 automated tests. Linux Electron tests used a local
Guacamole protocol fixture for the right-click menu, creating files, nested
uploads, checking folders and SSH clipboard guidance. A simulated Windows
editor launch exercised local changes, cancellation, confirmed writes and
cleanup. The Windows executable and company servers were not tested.

Version 1.3.1 was tested with Linux Electron and a local Guacamole protocol
fixture. A simulated editor launch exercised local changes, cancellation,
remote conflict detection, verified writes and cleanup. Windows Code.exe,
company data and the company gateway were not used. The VS Code integration
is in vscode.cjs and src/CodePanel.jsx. See tests/vscode.test.cjs.

Version 1.3.0 was exercised on Linux Electron with a local TLS test server
simulating nested folders, four concurrent sessions, RDP drive and SFTP
access, independent edits to the same path, uploads, downloads, file offers
and a desktop without file sharing. Tests also covered keyboard routing,
separate remote clipboards, closing sessions and sign-out.
Version 1.2.4 was tested with a local TLS test server simulating delayed displays, interrupted traffic, normal and abnormal socket
closure, and sign-in errors. Version 1.2.3 was separately exercised on Linux
with Guacamole 1.6.0, Dex, SSH/SFTP and xrdp. Neither the Windows runtime nor
your company infrastructure was available for testing.

To inspect the connection logic, start with src/remote.js and src/session.js.
RDP file offers are in src/rdp.js. The folder lookup is in groups.cjs. The session tabs and picker are in
src/Connections.jsx. The display is in src/Controls.jsx. The Electron request filters are in
network.cjs and policy.cjs. See tests/session.test.cjs for connection tests.

From the source archive, use Node 24 and npm. Run npm ci, npm test,
npm run build, npm run runtime and npm start. For development, the optional
managed configuration goes beside main.cjs. The npm tools require network
access for dependencies and are separate from the packaged app.
