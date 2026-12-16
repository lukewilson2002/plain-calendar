# Plain Calendar

A simple calendar for [Obsidian](https://obsidian.md). Browse your daily notes, and any other notes by date, in year, month, week and day views. It also adds a calendar layout to Bases.

This plugin works on desktop and mobile and follows your theme.

![Month view, with each day's notes listed](docs/month.png)

## How to use it

**Open it.** Click the calendar icon in the left ribbon, or run the **Open calendar** command. A small calendar is also added to the right sidebar. If you close it, run **Show calendar in right sidebar**.

![The calendar icon in the left ribbon, and the calendar in the right sidebar](docs/use-open.png)

**Change the view.** Pick Year, Month, Week or Day at the top. Click a day to see it in Day view, or a month's name in Year view to see that month. In the sidebar and on phones, tapping a day in Month view lists its notes underneath.

![The Year, Month, Week and Day buttons above Week view](docs/use-views.png)

**Read a day.** Day view shows the day's daily note at the top. If there isn't one and **Daily notes** is ticked in the Show menu, **Create daily note** makes it, using the folder, date format and template from **Settings → Daily notes**. If the day has no other notes, the daily note is shown in full. Otherwise, it shows its first lines, followed by the other notes with a short excerpt.

![Day view, with the start of a daily note above the day's other notes](docs/use-day.png)

**Open a note.** Click its title or excerpt. Cmd-click (Ctrl-click on Windows) opens it in a new tab.

![A note's title and excerpt in Day view](docs/use-open-note.png)

**Choose which notes to show.** Use the **Show** menu, and tick any mix of three choices. **Daily notes** puts each daily note on its own day, and is the only one ticked at first. **All notes** shows every note on the day it was created or modified. **Date mentions** adds notes that link to a day's daily note, such as `[[2026-12-16]]`, or have a tag ending in the date, such as `#journal/2026/12/16`. Dates typed as plain text don't count.

![The Show menu, with Daily notes, All notes and Date mentions ticked](docs/use-show.png)

**Use it in a Base.** In any Base, choose **Calendar** as the view's layout. It uses the Base's own filters, sorting, grouping and properties. In the view's options, **Date property** sets which date places each note, and **Starting view** sets the view it opens in. If you can edit the date property, the Base's **New** button fills in the day you're looking at.

![A Base's view options, with the Calendar layout, a date property and a starting view](docs/use-base.png)

**Set the first day of the week.** This is the only setting. It follows your language unless you change it.

![The First day of the week setting](docs/use-settings.png)

## Screenshots

**Year view.** A dot for each note on a day, up to six.

![Year view, with a dot for each note](docs/year.png)

**On a phone.** Month view and a Base.

<img src="docs/phone-month.png" width="260" alt="Month view on a phone"> <img src="docs/phone-bases.png" width="260" alt="A Base on a phone">

## Leaving feedback

Found a bug, or have an idea? [Open an issue on GitHub](https://github.com/lukewilson2002/plain-calendar/issues). Suggestions are welcome.

## Installing

Plain Calendar needs Obsidian 1.13.0 or later.

1. Download `main.js`, `manifest.json` and `styles.css` from the latest release.
2. Put them in `.obsidian/plugins/plain-calendar/` inside your vault.
3. Restart Obsidian, then turn on **Plain Calendar** in **Settings → Community plugins**.

## Privacy

Plain Calendar makes no network requests and collects nothing. It only changes your vault when you ask it to create a note.

## Troubleshooting

**A daily note doesn't appear.** Its file name and folder must match the date format and folder in **Settings → Daily notes**.

**The calendar says "Choose notes to show".** Tick at least one choice in the **Show** menu.

**A Base says some notes have no date.** Their date property is empty or isn't a date.

## Development

You need Node.js 22 or 24.

```bash
npm install
npm run dev
```

`npm run dev` rebuilds `main.js` whenever the source changes. To try it, clone this repository into `.obsidian/plugins/plain-calendar/` in a test vault, and reload the plugin after each build.

Before opening a pull request, run:

```bash
npm run build
npm run lint
npm test
```

To release a new version:

1. Run `npm version patch`, `minor` or `major`. This updates `manifest.json` and `versions.json`, commits them and adds a tag.
2. Push the commit and the tag. GitHub Actions then builds a draft release.
3. Publish the draft on GitHub.

## License

[MIT](LICENSE)
