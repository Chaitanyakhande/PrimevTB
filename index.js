(function () {
    'use strict';

    if (window.__pvTizenBrewV2Loaded) return;
    window.__pvTizenBrewV2Loaded = true;

    var inAdBreak = false;
    var savedMuted = null;
    var savedVolume = null;
    var activeVideo = null;
    var badgeEl = null;
    var currentFocusEl = null;

    function injectStyles() {
        if (document.getElementById('pv-tb-v2-css')) return;
        var style = document.createElement('style');
        style.id = 'pv-tb-v2-css';
        style.textContent = [
            '[data-card-entity-type="Sponsored"],',
            '[cel_widget_id*="sponsored"],',
            '[aria-label*="Sponsored"],',
            '.s-sponsored-info-icon { display: none !important; }',
            '.pv-tb-focus {',
            '  outline: 4px solid #38bdf8 !important;',
            '  outline-offset: 4px !important;',
            '  box-shadow: 0 0 24px rgba(56, 189, 248, 0.65) !important;',
            '}',
            '#pv-tb-badge {',
            '  position: fixed; top: 28px; right: 36px; z-index: 2147483647;',
            '  background: rgba(15, 23, 42, 0.88); color: #38bdf8;',
            '  border: 1px solid rgba(56, 189, 248, 0.4); border-radius: 10px;',
            '  padding: 10px 18px; font: 600 20px/1.2 sans-serif;',
            '  pointer-events: none; opacity: 0; transition: opacity 0.2s ease;',
            '}',
            '#pv-tb-badge.visible { opacity: 1; }'
        ].join('\n');
        (document.head || document.documentElement).appendChild(style);
    }

    function showBadge(text) {
        if (!document.body) return;
        if (!badgeEl) {
            badgeEl = document.createElement('div');
            badgeEl.id = 'pv-tb-badge';
            document.body.appendChild(badgeEl);
        }
        badgeEl.textContent = text;
        badgeEl.classList.add('visible');
    }

    function hideBadge() {
        if (badgeEl) badgeEl.classList.remove('visible');
    }

    // Spatial D-Pad navigation for desktop Prime Video pages on a TV remote
    function getFocusableElements() {
        var nodes = document.querySelectorAll(
            'a[href], button:not([disabled]), [role="button"], [tabindex="0"], input'
        );
        var list = [];
        for (var i = 0; i < nodes.length; i++) {
            var r = nodes[i].getBoundingClientRect();
            if (r.width > 8 && r.height > 8 && r.bottom >= 0 && r.right >= 0) {
                list.push({ el: nodes[i], rect: r });
            }
        }
        return list;
    }

    function setFocus(el) {
        if (currentFocusEl) currentFocusEl.classList.remove('pv-tb-focus');
        currentFocusEl = el;
        if (currentFocusEl) {
            currentFocusEl.classList.add('pv-tb-focus');
            try { currentFocusEl.focus({ preventScroll: false }); } catch (e) {}
            try { currentFocusEl.scrollIntoView({ block: 'center', inline: 'center', behavior: 'smooth' }); } catch (e) {}
        }
    }

    function moveFocus(dir) {
        var items = getFocusableElements();
        if (!items.length) return;
        if (!currentFocusEl || !document.contains(currentFocusEl)) {
            setFocus(items[0].el);
            return;
        }
        var cur = currentFocusEl.getBoundingClientRect();
        var cx = cur.left + cur.width / 2;
        var cy = cur.top + cur.height / 2;

        var best = null;
        var bestScore = Infinity;

        for (var i = 0; i < items.length; i++) {
            var el = items[i].el;
            if (el === currentFocusEl) continue;
            var r = items[i].rect;
            var nx = r.left + r.width / 2;
            var ny = r.top + r.height / 2;
            var dx = nx - cx;
            var dy = ny - cy;

            if (dir === 'left' && dx >= -10) continue;
            if (dir === 'right' && dx <= 10) continue;
            if (dir === 'up' && dy >= -10) continue;
            if (dir === 'down' && dy <= 10) continue;

            var primary = (dir === 'left' || dir === 'right') ? Math.abs(dx) : Math.abs(dy);
            var secondary = (dir === 'left' || dir === 'right') ? Math.abs(dy) : Math.abs(dx);
            var score = primary + secondary * 2.5;
            if (score < bestScore) {
                bestScore = score;
                best = el;
            }
        }
        if (best) setFocus(best);
    }

    document.addEventListener('keydown', function (e) {
        if (e.keyCode === 37) { e.preventDefault(); moveFocus('left'); }
        else if (e.keyCode === 38) { e.preventDefault(); moveFocus('up'); }
        else if (e.keyCode === 39) { e.preventDefault(); moveFocus('right'); }
        else if (e.keyCode === 40) { e.preventDefault(); moveFocus('down'); }
        else if (e.keyCode === 13 && currentFocusEl && document.contains(currentFocusEl)) {
            currentFocusEl.click();
        }
    }, true);

    // Ad-break mute + fast-forward (no fetch/XHR blocking so Play preflight isn't broken)
    var AD_SELECTORS = [
        '.atvwebplayersdk-ad-timer',
        '.atvwebplayersdk-ad-break-banner',
        '[data-testid="ad-break-indicator"]',
        '.ad-countdown'
    ];

    function isAdPlaying() {
        for (var i = 0; i < AD_SELECTORS.length; i++) {
            var el = document.querySelector(AD_SELECTORS[i]);
            if (el && el.offsetParent !== null && el.textContent.trim().length > 0) {
                return true;
            }
        }
        return false;
    }

    function setBestPlaybackRate(video) {
        var rates = [16.0, 8.0, 4.0, 2.0];
        for (var i = 0; i < rates.length; i++) {
            try {
                video.playbackRate = rates[i];
                if (video.playbackRate >= 2.0) return video.playbackRate;
            } catch (e) {}
        }
        return 1.0;
    }

    function restoreVideo(video) {
        if (!video) return;
        if (savedMuted !== null) video.muted = savedMuted;
        if (savedVolume !== null) video.volume = savedVolume;
        try { video.playbackRate = 1.0; } catch (e) {}
        savedMuted = null;
        savedVolume = null;
    }

    function tickPlayer() {
        if (!activeVideo || !document.contains(activeVideo)) {
            activeVideo = document.querySelector('.webPlayerElement video, video');
        }
        if (!activeVideo) return;

        var adActive = isAdPlaying();
        if (adActive && !inAdBreak) {
            inAdBreak = true;
            savedMuted = activeVideo.muted;
            savedVolume = activeVideo.volume;
            activeVideo.muted = true;
            var rate = setBestPlaybackRate(activeVideo);
            showBadge('Ad muted • ' + rate + 'x');
        } else if (adActive && inAdBreak) {
            if (!activeVideo.muted) activeVideo.muted = true;
            if (activeVideo.playbackRate < 2.0) setBestPlaybackRate(activeVideo);
        } else if (!adActive && inAdBreak) {
            inAdBreak = false;
            restoreVideo(activeVideo);
            hideBadge();
        }
    }

    injectStyles();
    setInterval(tickPlayer, 350);
})();
