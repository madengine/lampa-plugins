/* Continue Watch Fix 1.0.0 — Lampa 3.x
 * Adds a read-only combined history row. No external requests or storage writes.
 */
(function () {
    'use strict';
    var NAME = 'continue_watch_fix_ztw';
    var TITLE = 'Продолжить просмотр — всё';
    var LIMIT = 20;
    var COMPLETE = 90;
    var installed = false;
    var waiting = false;

    function list(value) { return Array.isArray(value) ? value : []; }
    function isTV(card) {
        return card.media_type === 'tv' || card.type === 'tv' ||
            !!(card.first_air_date || card.number_of_seasons || card.original_name);
    }
    function key(card) {
        return (card.source || 'tmdb') + ':' + (isTV(card) ? 'tv' : 'movie') + ':' + String(card.id);
    }
    function readProgress(L, card) {
        if (isTV(card) || !L.Timeline || typeof L.Timeline.watched !== 'function') return null;
        try {
            var value = L.Timeline.watched(card, true);
            var percent = Number(value && typeof value === 'object' ? value.percent : value);
            return isFinite(percent) && percent > 0 ? Math.min(percent, 100) : null;
        } catch (e) { return null; }
    }
    function collect(L) {
        var history = list(L.Favorite.get({type: 'history'}));
        var excluded = Object.create(null);
        var seen = Object.create(null);
        ['viewed', 'thrown'].forEach(function (type) {
            list(L.Favorite.get({type: type})).forEach(function (card) {
                if (card && card.id != null) excluded[key(card)] = true;
            });
        });
        var result = [];
        for (var i = 0; i < history.length && result.length < LIMIT; i++) {
            var card = history[i];
            if (!card || card.id == null) continue;
            var id = key(card);
            if (excluded[id] || seen[id]) continue;
            seen[id] = true;
            var progress = readProgress(L, card);
            // Unknown progress: retain history entry (WTCH may use its own hash).
            // Do not exclude a series just because one episode is finished.
            if (progress !== null && progress >= COMPLETE) continue;
            var copy = Object.assign({}, card);
            if (!copy.source) copy.source = 'tmdb';
            if (!copy.media_type) copy.media_type = isTV(card) ? 'tv' : 'movie';
            result.push(copy);
        }
        return result;
    }
    function install() {
        if (installed || window[NAME]) return;
        var L = window.Lampa;
        if (!L || !L.ContentRows || typeof L.ContentRows.add !== 'function' ||
            !L.Favorite || typeof L.Favorite.get !== 'function') return;
        L.ContentRows.add({
            name: NAME,
            title: TITLE,
            index: 1,
            screen: ['main'],
            call: function () {
                try {
                    var results = collect(L);
                    if (!results.length) return;
                    return function (done) {
                        done({title: TITLE, results: results});
                    };
                } catch (e) {
                    console.warn('[Continue Watch Fix]', e);
                }
            }
        });
        installed = true;
        window[NAME] = true;
        console.info('[Continue Watch Fix] installed');
    }
    function boot() {
        var L = window.Lampa;
        if (window.appready) install();
        else if (!waiting && L && L.Listener && typeof L.Listener.follow === 'function') {
            waiting = true;
            L.Listener.follow('app', function (e) {
                if (e && e.type === 'ready') install();
            });
        }
    }
    boot();
    if (!installed && !waiting) {
        var attempts = 0;
        var timer = setInterval(function () {
            boot();
            if (installed || waiting || ++attempts >= 80) clearInterval(timer);
        }, 250);
    }
})();
