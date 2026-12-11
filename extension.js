import GLib from 'gi://GLib';
import St from 'gi://St';
import Clutter from 'gi://Clutter';
import {Extension} from 'resource:///org/gnome/shell/extensions/extension.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';

const ZONES = [
    {name: 'Нью-Йорк', tz: 'America/New_York'},
    {name: 'Чикаго', tz: 'America/Chicago'},
    {name: 'Денвер', tz: 'America/Denver'},
    {name: 'Финикс', tz: 'America/Phoenix'},
    {name: 'Лос-Анджелес', tz: 'America/Los_Angeles'},
    {name: 'Анкоридж', tz: 'America/Anchorage'},
    {name: 'Гонолулу', tz: 'Pacific/Honolulu'},
];
const FACE = 36;

const MARGIN = 24;

function ymd(dt) {
    return dt.get_year() * 10000 + dt.get_month() * 100 + dt.get_day_of_month();
}

export default class UsaClockExtension extends Extension {
    enable() {
        this._rows = [];
        this._tickId = 0;
        this._alignId = 0;
        this._signals = [];

        this._build();
        Main.layoutManager._backgroundGroup.add_child(this._card);

        this._placeId = GLib.idle_add(GLib.PRIORITY_DEFAULT_IDLE, () => {
            this._placeId = 0;
            this._place();
            return GLib.SOURCE_REMOVE;
        });

        this._monId = Main.layoutManager.connect('monitors-changed', () => this._place());

        this._update();
        this._scheduleAligned();
    }

    disable() {
        if (this._placeId) {
            GLib.source_remove(this._placeId);
            this._placeId = 0;
        }
        if (this._alignId) {
            GLib.source_remove(this._alignId);
            this._alignId = 0;
        }
        if (this._tickId) {
            GLib.source_remove(this._tickId);
            this._tickId = 0;
        }
        if (this._monId) {
            Main.layoutManager.disconnect(this._monId);
            this._monId = 0;
        }
        if (this._card) {
            for (const [obj, id] of this._signals)
                obj.disconnect(id);
            this._card.destroy();
            this._card = null;
        }
        this._signals = [];
        this._rows = [];
    }

    // ---------- UI ----------

    _build() {
        this._card = new St.BoxLayout({
            style_class: 'usa-clock-card',
            orientation: Clutter.Orientation.VERTICAL,
            reactive: false,
        });

        ZONES.forEach((z, i) => {
            if (i > 0)
                this._card.add_child(new St.Widget({style_class: 'usa-clock-sep'}));
            this._addRow(z);
        });

        this._connect(this._card, 'notify::width', () => this._place());
    }

    _connect(obj, name, cb) {
        this._signals.push([obj, obj.connect(name, cb)]);
    }

    _addRow(zone) {
        const row = new St.BoxLayout({style_class: 'usa-clock-row'});

        const rec = {
            zone,
            hour: 12,
            minute: 0,
            tz: GLib.TimeZone.new_identifier(zone.tz) ?? GLib.TimeZone.new_utc(),
        };

        const face = new St.DrawingArea({
            width: FACE,
            height: FACE,
            y_align: Clutter.ActorAlign.CENTER,
        });
        this._connect(face, 'repaint', () => this._paintFace(face, rec));
        row.add_child(face);

        const names = new St.BoxLayout({
            orientation: Clutter.Orientation.VERTICAL,
            x_expand: true,
            y_align: Clutter.ActorAlign.CENTER,
        });
        names.add_child(new St.Label({text: zone.name, style_class: 'usa-clock-name'}));
        const sub = new St.Label({style_class: 'usa-clock-sub'});
        names.add_child(sub);
        row.add_child(names);

        const time = new St.Label({
            style_class: 'usa-clock-time',
            y_align: Clutter.ActorAlign.CENTER,
        });
        row.add_child(time);

        this._card.add_child(row);
        rec.face = face;
        rec.sub = sub;
        rec.time = time;
        this._rows.push(rec);
    }

    _paintFace(area, rec) {
        const cr = area.get_context();
        const c = FACE / 2;
        const isDay = rec.hour >= 7 && rec.hour < 19;
        const fg = isDay ? [0.11, 0.11, 0.12] : [0.93, 0.93, 0.95];

        if (isDay) {
            cr.setSourceRGB(0.961, 0.961, 0.961);
            cr.arc(c, c, c - 1, 0, 2 * Math.PI);
            cr.fill();
        } else {
            cr.setSourceRGB(0.11, 0.11, 0.118);
            cr.arc(c, c, c - 1, 0, 2 * Math.PI);
            cr.fill();
            cr.setSourceRGBA(0.55, 0.55, 0.58, 1);
            cr.setLineWidth(1);
            cr.arc(c, c, c - 1.5, 0, 2 * Math.PI);
            cr.stroke();
        }

        cr.setSourceRGB(fg[0], fg[1], fg[2]);
        cr.setLineWidth(1);
        for (let i = 0; i < 12; i++) {
            const a = i * Math.PI / 6;
            const r1 = c - 2.5;
            const r2 = c - (i % 3 === 0 ? 6 : 4.5);
            cr.moveTo(c + r1 * Math.sin(a), c - r1 * Math.cos(a));
            cr.lineTo(c + r2 * Math.sin(a), c - r2 * Math.cos(a));
            cr.stroke();
        }

        const hand = (angle, len, width) => {
            cr.setLineWidth(width);
            cr.setLineCap(1); // ROUND
            cr.moveTo(c, c);
            cr.lineTo(c + len * Math.sin(angle), c - len * Math.cos(angle));
            cr.stroke();
        };
        cr.setSourceRGB(fg[0], fg[1], fg[2]);
        hand(((rec.hour % 12) + rec.minute / 60) / 12 * 2 * Math.PI, c * 0.5, 1.8);
        hand(rec.minute / 60 * 2 * Math.PI, c * 0.75, 1.3);

        cr.setSourceRGB(0.941, 0.604, 0.216);
        cr.arc(c, c, 1.8, 0, 2 * Math.PI);
        cr.fill();

        cr.$dispose();
    }

    // ---------- time ----------

    _update() {
        if (!this._card)
            return;
        const local = GLib.DateTime.new_now_local();
        const localOff = local.get_utc_offset();
        const localYmd = ymd(local);

        for (const r of this._rows) {
            const dt = GLib.DateTime.new_now(r.tz);
            r.hour = dt.get_hour();
            r.minute = dt.get_minute();
            r.time.text = dt.format('%H:%M');

            const diffH = (dt.get_utc_offset() - localOff) / 3600000000;
            const abs = Math.abs(diffH);
            const num = Number.isInteger(abs) ? `${abs}` : abs.toFixed(1).replace('.', ',');
            const diffStr = diffH === 0 ? '0 ч' : `${diffH < 0 ? '−' : '+'}${num} ч`;

            const d = ymd(dt);
            const day = d < localYmd ? 'Вчера' : d > localYmd ? 'Завтра' : 'Сегодня';
            r.sub.text = `${day}, ${diffStr}`;

            r.face.queue_repaint();
        }
    }

    _scheduleAligned() {
        const now = GLib.DateTime.new_now_local();
        const secs = 60 - now.get_second();
        this._alignId = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, secs, () => {
            this._alignId = 0;
            this._update();
            this._tickId = GLib.timeout_add_seconds(GLib.PRIORITY_DEFAULT, 60, () => {
                this._update();
                return GLib.SOURCE_CONTINUE;
            });
            return GLib.SOURCE_REMOVE;
        });
    }

    // ---------- position ----------

    _place() {
        if (!this._card)
            return;
        const m = Main.layoutManager.primaryMonitor;
        if (!m)
            return;
        const [w] = this._card.get_size();
        const wa = Main.layoutManager.getWorkAreaForMonitor(Main.layoutManager.primaryIndex);
        const x = wa.x + wa.width - w - MARGIN;
        const y = wa.y + MARGIN;
        this._card.set_position(Math.round(x), Math.round(y));
    }
}
