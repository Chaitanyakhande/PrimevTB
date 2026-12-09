(function () {
    'use strict';

    if (window.__pvTizenBrewLoaded) return;
    window.__pvTizenBrewLoaded = true;

    var enabled = true;
    var inAdBreak = false;
    var savedMuted = null;
    var savedVolume = null;
    var activeVideo = null;
    var badgeEl = null;

    var BLOCKED_HOSTS = [
        'amazon-adsystem.com',
        'doubleclick.net',
        'googlesyndication.com',
        'fls-na.amazon.com',
        'fls-eu.amazon.com',
        'fls-fe.amazon.com'
    ];

    function isBlockedUrl(url) {
        if (!enabled || !url || typeof url !== 'string') return false;
        var lower = url.toLowerCase();
        for (var i = 0; i < BLOCKED_HOSTS.length; i++) {
            if (lower.indexOf(BLOCKED_HOSTS[i]) !== -1) return true;
        }
        return false;
    }

    // 1. Lightweight network beacon/ad-script filter (runs at document_start)
    if (window.fetch) {
        var origFetch = window.fetch;
        window.fetch = function (input, init) {
            var url = typeof input === 'string' ? input : (input && input.url) || '';
            if (isBlockedUrl(url)) {
                return Promise.resolve(new Response('', { status: 204, statusText: 'Blocked' }));
            }
            return origFetch.apply(this, arguments);
        };
    }

    if (window.XMLHttpRequest) {
        var origOpen = XMLHttpRequest.prototype.open;
        var origSend = XMLHttpRequest.prototype.send;
        XMLHttpRequest.prototype.open = function (method, url) {
            this.__pvBlocked = isBlockedUrl(url);
            return origOpen.apply(this, arguments);
        };
        XMLHttpRequest.prototype.send = function () {
            if (this.__pvBlocked) {
                try { this.abort(); } catch (e) {}
                return;
            }
            return origSend.apply(this, arguments);
        };
    }

    // 2. Inject lightweight CSS once (avoids expensive full-DOM MutationObserver on TV)
    function injectStyles() {
        if (document.getElementById('pv-tb-adblock-css')) return;
        var style = document.createElement('style');
        style.id = 'pv-tb-adblock-css';
        style.textContent = [
            '[data-card-entity-type="Sponsored"],',
            '[cel_widget_id*="sponsored"],',
            '[aria-label*="Sponsored"],',
            '.s-sponsored-info-icon { display: none !important; }',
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

    function showBadge(text, autoHideMs) {
        if (!document.body) return;
        if (!badgeEl) {
            badgeEl = document.createElement('div');
            badgeEl.id = 'pv-tb-badge';
            document.body.appendChild(badgeEl);
        }
        badgeEl.textContent = text;
        badgeEl.classList.add('visible');
        if (autoHideMs) {
            clearTimeout(badgeEl.__hideTimer);
            badgeEl.__hideTimer = setTimeout(function () {
                if (badgeEl) badgeEl.classList.remove('visible');
            }, autoHideMs);
        }
    }

    function hideBadge() {
        if (badgeEl) badgeEl.classList.remove('visible');
    }

    // 3. TV-optimized ad-break detector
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
        if (!enabled) return;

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

    // 4. Remote control shortcuts:
    //    Red button (403): Toggle AdBlock on/off
    //    Green button (404): Switch between primevideo.com and amazon.in
    document.addEventListener('keydown', function (e) {
        if (e.keyCode === 403) { // ColorF0Red
            enabled = !enabled;
            if (!enabled && inAdBreak) {
                inAdBreak = false;
                restoreVideo(activeVideo);
            }
            showBadge('AdBlock: ' + (enabled ? 'ON' : 'OFF'), 2200);
        } else if (e.keyCode === 404) { // ColorF1Green
            var onAmazonIn = location.hostname.indexOf('amazon.in') !== -1;
            location.href = onAmazonIn
                ? 'https://www.primevideo.com/'
                : 'https://www.amazon.in/gp/video/storefront';
        }
    });

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', injectStyles);
    } else {
        injectStyles();
    }

    setInterval(tickPlayer, 350);
})();
