(function () {
    'use strict';
    if (window.lampaWatchPlatforms) return;
    window.lampaWatchPlatforms = true;

    var sites = [
        {title: 'FanFilm4K', base: 'https://v17.fanfilm4k.media', mobland: '/76745-gangsterlend-serial.html'},
        {title: 'KinoKaper', base: 'https://kinokaper.com', mobland: '/5947-gangsterlend.html'}
    ];

    function destination(site, card) {
        var title = card.title || card.name || card.original_title || card.original_name;
        var original = card.original_name || card.original_title || '';
        var year = String(card.first_air_date || card.release_date || '').slice(0, 4);
        if (!title) return site.base + '/';
        if (year === '2025' && (/^mobland$/i.test(original) || /^гангстерленд$/i.test(title))) {
            return site.base + site.mobland;
        }
        return site.base + '/index.php?do=search&subaction=search&story=' + encodeURIComponent(title);
    }

    function start() {
        Lampa.Listener.follow('full', function (event) {
            if (event.type !== 'complite' || !event.data || !event.data.movie) return;
            var root = event.object.activity.render();
            var row = root.find('.full-start-new__buttons, .full-start__buttons').first();
            if (!row.length || row.find('.watch-platforms').length) return;
            var button = $('<div class="full-start__button selector watch-platforms"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 3v18l14-9z"/></svg><span>Смотреть на площадке</span></div>');
            button.on('hover:enter', function () {
                Lampa.Select.show({
                    title: 'Смотреть на площадке',
                    items: sites,
                    onSelect: function (site) {
                        Lampa.Controller.toggle('full_start');
                        window.location.assign(destination(site, event.data.movie));
                    },
                    onBack: function () { Lampa.Controller.toggle('full_start'); }
                });
            });
            row.append(button);
        });
    }

    if (window.appready) start();
    else Lampa.Listener.follow('app', function (event) {
        if (event.type === 'ready') start();
    });
})();