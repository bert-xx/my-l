(function () {
    'use strict';
    if (window.platformStreamPlugin) return;
    window.platformStreamPlugin = true;
    var sites = [
        {title: 'KinoKaper', base: 'https://kinokaper.com', known: '/5947-gangsterlend.html'},
        {title: 'FanFilm4K', base: 'https://v17.fanfilm4k.media', known: '/76745-gangsterlend-serial.html'}
    ];
    var api = 'https://plapi.cdnvideohub.com/api/v1/player/sv';
    function get(url, json) {
        return new Promise(function (resolve, reject) {
            var net = new Lampa.Reguest();
            net.timeout(15000);
            net['native'](url, resolve, function (e) {
                reject(new Error('Запрос к ' + new URL(url).hostname + ': ' + ((e && e.status) || 'нет доступа с устройства')));
            }, false, {dataType: json ? 'json' : 'text'});
        });
    }
    function choose(title, items, next) {
        Lampa.Select.show({title: title, items: items, onSelect: function (item) {
            Lampa.Controller.toggle('full_start');
            Promise.resolve().then(function () { return next(item); })['catch'](function (e) { Lampa.Noty.show(e.message); });
        }, onBack: function () { Lampa.Controller.toggle('full_start'); }});
    }
    function address(value, base) {
        var url = new URL(value, base);
        if (!/^https?:$/.test(url.protocol)) throw new Error('Неподдерживаемая ссылка');
        return url.href;
    }
    function launch(url, title, hls) {
        if (!hls) { Lampa.Player.play({url: url, title: title}); return; }
        return get(url, false).then(function (text) {
            var lines = String(text).trim().split(/\r?\n/);
            if (lines[0] !== '#EXTM3U') throw new Error('Источник не вернул HLS-плейлист');
            var best = null;
            lines.forEach(function (line, i) {
                if (line.indexOf('#EXT-X-STREAM-INF:') !== 0 || !lines[i+1] || lines[i+1][0] === '#') return;
                var height = Number((line.match(/RESOLUTION=\d+x(\d+)/i) || [0,0])[1]);
                var rate = Number((line.match(/[:,]BANDWIDTH=(\d+)/i) || [0,0])[1]);
                if (!best || height > best.height || (height === best.height && rate > best.rate))
                    best = {height: height, rate: rate, path: lines[i+1].trim(), attributes: line};
            });
            // Keep the master when alternate tracks live in separate playlists.
            var separate = best && /(?:,|:)(?:AUDIO|SUBTITLES)=/.test(best.attributes);
            Lampa.Player.play({url: best && !separate ? address(best.path,url) : url, title: title});
        });
    }
    function playHub(widget, title) {
        var pub = widget.getAttribute('data-publisher-id'), id = widget.getAttribute('data-title-id');
        if (!pub || !id) throw new Error('Карточка не содержит идентификатор видео');
        var list = api + '/playlist?pub=' + encodeURIComponent(pub) + '&aggr=' + encodeURIComponent(widget.getAttribute('data-aggregator') || 'kp') + '&id=' + encodeURIComponent(id) + '&inct=true';
        return get(list,true).then(function (p) {
            var rows = (p.items || []).filter(function (x) { return x.vkId; });
            if (!rows.length) throw new Error('Список видео пуст');
            function voices(matches, label) {
                choose('Озвучка',matches.map(function (x) { return {title:String(x.voiceStudio || x.voiceType || 'Оригинал'), video:x}; }),function (v) {
                    return get(list,true).then(function (fresh) {
                        if (!fresh.vt) throw new Error('Плеер не выдал параметр воспроизведения');
                        return get(api + '/video/' + encodeURIComponent(v.video.vkId) + '?vt=' + encodeURIComponent(fresh.vt),true);
                    }).then(function (data) {
                        var hls = (data.sources && data.sources.hlsUrl) || data.hlsUrl;
                        if (!hls) throw new Error('VideoHUB не выдал ссылку на поток');
                        return launch(address(hls,api),label,true);
                    });
                });
            }
            if (!p.isSerial) return voices(rows,title);
            function numbers(field, records) {
                return records.map(function (r) {return Number(r[field]);}).filter(function (n,i,a) {return n > 0 && a.indexOf(n) === i;}).sort(function(a,b){return a-b;});
            }
            choose('Сезон',numbers('season',rows).map(function(n){return {title:'Сезон '+n,n:n};}),function(s){
                var season=rows.filter(function(r){return Number(r.season)===s.n;});
                choose('Серия',numbers('episode',season).map(function(n){return {title:'Серия '+n,n:n};}),function(e){
                    voices(season.filter(function(r){return Number(r.episode)===e.n;}),title+' · '+s.n+'×'+e.n);
                });
            });
        });
    }
    function openCard(url, title) {
        return get(url,false).then(function (html) {
            var doc = new DOMParser().parseFromString(html,'text/html');
            var widget = doc.querySelector('video-player[data-publisher-id][data-title-id]');
            if (widget) return playHub(widget,title);
            var media = Array.prototype.slice.call(doc.querySelectorAll('video[src],video source[src]')).filter(function(el){
                return /\.(m3u8|mp4)(?:[?#]|$)/i.test(el.getAttribute('src'));
            });
            media.sort(function(a,b){return parseInt(b.getAttribute('size')||b.getAttribute('label')||0,10)-parseInt(a.getAttribute('size')||a.getAttribute('label')||0,10);});
            if (!media.length) throw new Error('Страница не отдала поддерживаемый видеопоток');
            var src=address(media[0].getAttribute('src'),url);
            return launch(src,title,/\.m3u8(?:[?#]|$)/i.test(src));
        });
    }
    function find(site, card) {
        var title=card.title||card.name||card.original_title||card.original_name;
        if(!title) throw new Error('У карточки нет названия');
        if (/^(Гангстерленд|MobLand)$/i.test(title) && String(card.first_air_date||card.release_date||'').slice(0,4)==='2025')
            return openCard(site.base+site.known,title);
        return get(site.base+'/index.php?do=search&subaction=search&story='+encodeURIComponent(title),false).then(function(html){
            var doc=new DOMParser().parseFromString(html,'text/html'), seen={}, hits=[];
            Array.prototype.forEach.call(doc.querySelectorAll('a[href]'),function(a){
                var text=a.textContent.trim(), raw=a.getAttribute('href');
                if(!text || !/\.html(?:[?#]|$)/i.test(raw)) return;
                var u=new URL(raw,site.base);
                if(u.origin!==site.base || !/\/\d+-/.test(u.pathname) || seen[u.href]) return;
                seen[u.href]=true; hits.push({title:text,url:u.href});
            });
            if(!hits.length) throw new Error('Поиск площадки не вернул карточек');
            choose('Выберите фильм или сериал',hits,function(hit){return openCard(hit.url,hit.title);});
        });
    }
    function start() {
        Lampa.Listener.follow('full',function(e){
            if(e.type!=='complite'||!e.data||!e.data.movie) return;
            var row=e.object.activity.render().find('.full-start-new__buttons,.full-start__buttons').first();
            if(!row.length||row.find('.watch-platform-stream').length) return;
            var button=$('<div class="full-start__button selector watch-platform-stream"><span>Смотреть на площадке</span></div>');
            button.on('hover:enter',function(){choose('Источник видео',sites,function(site){return find(site,e.data.movie);});});
            row.append(button);
        });
    }
    if(window.appready) start(); else Lampa.Listener.follow('app',function(e){if(e.type==='ready') start();});
})();