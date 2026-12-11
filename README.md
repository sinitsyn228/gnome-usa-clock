# USA Clock

A GNOME Shell desktop widget that shows the current time across US time zones.
Each city gets an analog clock face (light by day, dark by night), the day
(Today / Yesterday / Tomorrow) with the offset from your local time, and the
digital time.

The widget sits on the desktop layer, pinned to the top-right corner of the
primary monitor. It ignores clicks, so it never gets in the way.

## Cities

New York, Chicago, Denver, Phoenix, Los Angeles, Anchorage, Honolulu.

## Install

Requires GNOME Shell 51.

```sh
git clone https://github.com/sinitsyn228/gnome-usa-clock \
  ~/.local/share/gnome-shell/extensions/usa-clock@local
```

Log out and back in (required on Wayland), then:

```sh
gnome-extensions enable usa-clock@local
```

## Customize

Cities live in the `ZONES` list at the top of `extension.js`; colors, fonts and
sizes are in `stylesheet.css`. Margin from the screen edge is the `MARGIN`
constant.

## License

MIT
