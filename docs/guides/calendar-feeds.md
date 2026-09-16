# Calendars and Feeds

OrgDown's calendar has one way in and one way out, and both of them are iCalendar
(`ADR-0037`). This guide covers both: showing somebody else's calendar inside
OrgDown, and handing out an address so a calendar application can show yours.

## What a subscription is

A subscription is an address. The calendar reads it, draws what it finds, and
**writes nothing**: the events are not copied into your files, they cannot be
dragged, and there is nothing to open behind them. If a subscribed meeting
belongs in your notes, that is promotion (`F-IA-007`), the same act as promoting
anything else you read — the application writes, and you keep it.

The address is saved in the workspace (`.orgdown/config.json`'s
`calendarFeedUrl`), so it travels with the folder rather than with the machine.

## Pointing OrgDown at a feed

1. Start the local bridge, which is the side that does the fetching:

   ```bash
   pnpm --filter @orgdown/api dev
   ```

   A page cannot read a feed on another origin, and the renderer should not be
   the thing holding network permissions — this is the same boundary that serves
   the agent bridge (`ADR-0008`, `ADR-0023`).
2. Open the calendar and press the feed button in the toolbar (the one left of
   `＋`), then paste the address.
3. The line under the toolbar says which calendar it is and how many items this
   period holds. Nothing is said while everything is fine beyond that one line.

Where the address comes from depends on the calendar you are reading:

| Calendar | What to paste |
| :--- | :--- |
| Google Calendar | Settings ▸ your calendar ▸ *Secret address in iCal format* |
| Outlook / Microsoft 365 | Calendar settings ▸ Shared calendars ▸ *Publish a calendar* → the ICS link |
| Apple Calendar | Share the calendar ▸ *Public Calendar* → the `webcal://` link (change `webcal://` to `https://`) |
| Anything else | Any URL that answers with `BEGIN:VCALENDAR` |

## What OrgDown will and will not accept

The reader is deliberately partial, and says so rather than guessing
(`apps/api/src/calendar/feed.ts`):

* `http` and `https` only — `file://` and the other schemes are refused;
* at most 400 days of window at a time, and at most 4 MB of feed;
* the body has to be a calendar (`BEGIN:VCALENDAR`), not a web page;
* recurrences it understands: `DAILY`, `WEEKLY`, `MONTHLY`, `YEARLY`, with
  `INTERVAL`, `COUNT`, `UNTIL` and `BYDAY`. Anything else is drawn **once**, in
  the day the feed gives, rather than expanded into a series that might be
  wrong;
* a feed that is too long comes back marked as truncated, and the calendar says
  so under the toolbar.

Times are read the way the feed writes them: a `TZID` is taken at face value,
a UTC stamp is converted to your local day, and a date with no time is an
all-day event — which is what lands in the all-day row.

## When it does not work

The failure is shown under the toolbar, in the words of the thing that knows what
went wrong:

| What it says | What it means |
| :--- | :--- |
| 连不上本地 agent 桥接 | The API is not running — start it (step 1 above) |
| 只支持 http 或 https 的订阅地址 | The address is a `file://` or another scheme |
| 这个地址返回的不是日历文件（没有 BEGIN:VCALENDAR） | It answered with HTML — usually a login page or the wrong link |
| 订阅地址返回了 404（或 401、403…） | The address is stale, or the calendar is no longer shared publicly |
| 订阅地址超时没有回应 | The host did not answer within ten seconds |
| 订阅内容太大，读不了 | Over 4 MB — subscribe to a smaller calendar, or a narrower one |

## Privacy

An address is a capability: anyone who has it can read the calendar behind it,
and OrgDown stores it in plain text in the workspace, because the workspace is
already the place your material lives. Prefer the "secret address" that each
provider offers over a public one, and treat the address itself as the secret.

## Publishing OrgDown to a calendar application

The other direction. It is **off until you turn it on**, because a feed is an
address anyone who has it can read — so the switch is a button rather than a
default:

1. Start the bridge knowing where your workspace is:

   ```bash
   ORGDOWN_WORKSPACE=/path/to/your/workspace pnpm --filter @orgdown/api dev
   ```

2. Open the calendar, press the feed button in the toolbar, and find

   > 让别人订阅 OrgDown → **打开发布**

   The service mints a token, writes it to `.orgdown/calendar.json` beside your
   workspace (readable by you and nobody else), and the four addresses appear.

For a terminal or a script that wants to override the workspace, the environment
variable still works and still wins:

```bash
ORGDOWN_WORKSPACE=/path/to/your/workspace \
ORGDOWN_CALENDAR_TOKEN=$(openssl rand -hex 16) \
pnpm --filter @orgdown/api dev
```

When the token came from the environment, the dialog says so and offers no
buttons: the operator's override is not something a screen may pretend to undo.

The four addresses it lists are:

| Address ends in | It carries |
| :--- | :--- |
| `/planned.ics` | The day a task means to start (`SCHEDULED:`) |
| `/deadline.ics` | The day it has to be done (`DEADLINE:`) |
| `/event.ics` | Appointments written in the text (a timestamp *with a time*) |
| `/recorded.ics` | What actually happened (`CLOCK:` intervals) |

Copy one and paste it where your calendar application asks for a URL:

* **Calendar (macOS)**: File ▸ New Calendar Subscription ▸ paste ▸ choose an
  auto-refresh interval. Five minutes is fine — the feed answers `304` when
  nothing changed (the date it sends back is when your records were last
  written, not when the request arrived, so an unchanged workspace really does
  answer with headers alone), so a refresh is nearly free.
* **Thunderbird / Lightning, Fantastical, BusyCal**: subscribe to a calendar by
  URL, the same address.
* **Outlook and Google Calendar**: they fetch the address from *their* servers,
  so `127.0.0.1` can never work for them. Publishing to those means putting the
  same feed somewhere reachable, which is a decision about exposure rather than a
  setting in this application.
* **iPhone / iPad**: the device fetches it, so it needs the machine's **network
  address** and the app running. Turn on 「让同一个局域网里的设备订阅」 in the same
  dialog, paste the 局域网 address it shows (the token is in it), and set the
  refresh interval in Settings ▸ Calendar ▸ Accounts ▸ Subscribed Calendars. That
  switch opens one thing and one thing only: the read-only feed. The agent bridge,
  capture and transcription stay loopback-only, so a device on the same Wi-Fi can
  read a calendar and cannot run anything on this machine.

What the feed says about itself:

* the calendar is named `OrgDown · 计划` and so on, which is what shows up in the
  subscriber's calendar list;
* a task's date is a **whole-day** event (`VALUE=DATE`), because that is what the
  file meant — nothing invented an hour, and nothing invented a duration;
* an appointment keeps the wall-clock time the file wrote, with a `TZID` naming
  your zone rather than converted to UTC behind your back;
* every event's `UID` is built from the id the file carries, so a subscriber
  updates the event it saw last time rather than adding a second copy;
* the window is a year back and two years on. A feed is a calendar, not a backup:
  older or further-away records are simply not in it.

Two things it deliberately does not do: it never writes back (a subscription is
read-only in every client that speaks it), and it never carries the body of an
entry — a title, a time and which calendar it came from, which is what a
calendar list is for. If a note should be readable somewhere else, that is
export (`F-OE-004`), not a calendar feed.

### Turning it off again

**关闭发布** in the same dialog takes the token away, and the addresses stop
answering immediately: a wrong or missing token is a `404`, never a redirect and
never a "close, try again". **换一组地址** replaces the token, which is the answer
to one address leaking — every address changes at once, and each subscriber keeps
the old one until you remove the calendar on its side.

If the service was started with `ORGDOWN_CALENDAR_TOKEN`, neither button can do
anything: the environment wins, the dialog says so, and turning it off means
starting the bridge again without it.
