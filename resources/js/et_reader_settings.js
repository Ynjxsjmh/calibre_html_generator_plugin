/* et-reader-settings */
(function () {
    'use strict';

    var PANEL_ID = 'et-reader-settings';

    var KEY_THEME = 'et-reader-theme';
    var KEY_FONT = 'et-reader-font-size';
    var KEY_LINE = 'et-reader-line-height';
    var KEY_WIDTH = 'et-reader-width';
    var KEY_TYPOGRAPHY_PREFIX = 'et-reader-typography';

    var TYPOGRAPHY_ATTR = 'data-et-typography';

    var FONT_MIN = 13;
    var FONT_MAX = 40;
    var FONT_STEP = 1;

    var LINE_MIN = 1.2;
    var LINE_MAX = 2.4;
    var LINE_STEP = 0.1;

    // Must stay in sync with :root and @media (max-width: 768px) in et_reader_settings.css.
    var DEFAULT_FONT_DESKTOP = 18;
    var DEFAULT_LINE_DESKTOP = 1.7;
    var DEFAULT_FONT_MOBILE = 17;
    var DEFAULT_LINE_MOBILE = 1.6;
    var NARROW_MEDIA = '(max-width: 768px)';

    var WIDTH_PRESETS = [
        { key: 'narrow', label: '窄', value: '44rem' },
        { key: 'medium', label: '适中', value: '56rem' },
        { key: 'wide', label: '宽', value: '72rem' },
        { key: 'full', label: '铺满', value: '100%' }
    ];
    var DEFAULT_WIDTH_INDEX = WIDTH_PRESETS.length - 1;

    function onReady(fn) {
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', fn);
        } else {
            fn();
        }
    }

    function clamp(n, lo, hi) {
        if (n < lo) return lo;
        if (n > hi) return hi;
        return n;
    }

    function safeGet(key) {
        try {
            return window.localStorage ? window.localStorage.getItem(key) : null;
        } catch (e) {
            return null;
        }
    }

    function safeSet(key, value) {
        try {
            if (window.localStorage) window.localStorage.setItem(key, String(value));
        } catch (e) {
            // ignore
        }
    }

    function safeRemove(key) {
        try {
            if (window.localStorage) window.localStorage.removeItem(key);
        } catch (e) {
            // ignore
        }
    }

    function getTypographyStorageKey() {
        try {
            if (window.location && window.location.pathname) {
                return KEY_TYPOGRAPHY_PREFIX + ':' + window.location.pathname;
            }
        } catch (e) {
            // ignore
        }
        return KEY_TYPOGRAPHY_PREFIX;
    }

    function isNarrowViewport() {
        try {
            if (window.matchMedia) return window.matchMedia(NARROW_MEDIA).matches;
        } catch (e) {
            // ignore
        }
        var w = (window.innerWidth || 0) ||
            (document.documentElement ? (document.documentElement.clientWidth || 0) : 0);
        return w > 0 && w <= 768;
    }

    function getDefaultFontSize() {
        return isNarrowViewport() ? DEFAULT_FONT_MOBILE : DEFAULT_FONT_DESKTOP;
    }

    function getDefaultLineHeight() {
        return isNarrowViewport() ? DEFAULT_LINE_MOBILE : DEFAULT_LINE_DESKTOP;
    }

    function parsePx(s) {
        if (!s) return null;
        var n = parseFloat(String(s).replace('px', ''));
        return isFinite(n) ? n : null;
    }

    var NON_BODY_CLASS_RE = /\b(title\d*|subtitle|heading\d*|header|caption|figcaption|footnote\d*|endnote\d*|copyright\d*|author|publisher|toc|cover)\b/i;
    var HEADING_TAGS = { H1: 1, H2: 1, H3: 1, H4: 1, H5: 1, H6: 1 };

    function getCompactTextLength(el) {
        if (!el) return 0;
        return (el.textContent || '').replace(/\s+/g, '').length;
    }

    function isLikelyNonBodyElement(el) {
        if (!el || el.nodeType !== 1) return true;
        if (HEADING_TAGS[el.tagName]) return true;
        var cls = (typeof el.className === 'string') ? el.className : '';
        if (cls && NON_BODY_CLASS_RE.test(cls)) return true;
        return false;
    }

    function pickModeNumber(values, fallback) {
        if (!values || !values.length) return fallback;
        var counts = Object.create(null);
        var sorted = values.slice().sort(function (a, b) { return a - b; });
        var median = sorted[Math.floor(sorted.length / 2)];
        var bestVal = median;
        var bestCount = 0;

        for (var i = 0; i < sorted.length; i++) {
            var v = sorted[i];
            var k = String(v);
            var c = (counts[k] || 0) + 1;
            counts[k] = c;
            if (c > bestCount || (c === bestCount && Math.abs(v - median) < Math.abs(bestVal - median))) {
                bestCount = c;
                bestVal = v;
            }
        }
        return bestVal;
    }

    function collectBodySampleElements() {
        // Prefer actual body text containers (including div-based books with 0 <p> tags).
        var selectors = [
            '.et-epub-body p',
            '.et-epub-body .et-src',
            '.et-epub-body .et-tr',
            '#et-reader p',
            '.et-epub-body div',
            'p'
        ];
        var pool = null;
        for (var i = 0; i < selectors.length; i++) {
            try {
                var nodes = document.querySelectorAll(selectors[i]);
                if (nodes && nodes.length >= 5) {
                    pool = nodes;
                    break;
                }
                if (!pool && nodes && nodes.length > 0) {
                    pool = nodes;
                }
            } catch (e0) {
                // ignore
            }
        }
        if (!pool || !pool.length) {
            var fb = document.body || document.documentElement;
            return fb ? [fb] : [];
        }

        // Sample evenly across the middle 15%–85% of the book to avoid cover/title/copyright
        // pages at the start and endnotes/index at the end.
        var total = pool.length;
        var startIdx = total >= 20 ? Math.floor(total * 0.15) : 0;
        var endIdx = total >= 20 ? Math.max(startIdx + 1, Math.floor(total * 0.85)) : total;
        var span = endIdx - startIdx;
        var maxChecks = Math.min(span, 48);
        var step = Math.max(1, Math.floor(span / maxChecks));

        var strictSamples = [];
        var looseSamples = [];

        for (var idx = startIdx; idx < endIdx && strictSamples.length < 16; idx += step) {
            var el = pool[idx];
            if (!el) continue;
            var len = getCompactTextLength(el);
            if (len < 12) continue;
            if (!isLikelyNonBodyElement(el) && len >= 36) {
                strictSamples.push(el);
            } else if (looseSamples.length < 16) {
                looseSamples.push(el);
            }
        }

        if (strictSamples.length >= 3) return strictSamples;
        if (strictSamples.length > 0) return strictSamples.concat(looseSamples).slice(0, 16);
        if (looseSamples.length > 0) return looseSamples;
        return [pool[startIdx] || pool[0]];
    }

    function sampleBodyTypography() {
        var samples = collectBodySampleElements();
        var fontSizes = [];
        var lineRatios = [];

        for (var i = 0; i < samples.length; i++) {
            var el = samples[i];
            try {
                var cs = window.getComputedStyle(el);
                if (!cs || cs.display === 'none' || cs.visibility === 'hidden') continue;
                var fsPx = parsePx(cs.fontSize);
                if (fsPx != null && fsPx > 0) {
                    fontSizes.push(Math.round(fsPx));
                    var lhPx = parsePx(cs.lineHeight);
                    if (lhPx != null) {
                        var r = lhPx / fsPx;
                        if (isFinite(r) && r > 0.5 && r < 4) {
                            lineRatios.push(Math.round(r * 10) / 10);
                        }
                    } else {
                        // Browser `line-height: normal` typically resolves around ~1.2.
                        lineRatios.push(1.2);
                    }
                }
            } catch (e) {
                // ignore
            }
        }

        return {
            fontSize: pickModeNumber(fontSizes, 16),
            lineHeight: pickModeNumber(lineRatios, 1.2)
        };
    }

    function findWidthIndex(key) {
        for (var i = 0; i < WIDTH_PRESETS.length; i++) {
            if (WIDTH_PRESETS[i].key === key) return i;
        }
        return -1;
    }

    function applyTheme(theme, persist) {
        var t = theme || 'default';
        try {
            if (t === 'default') {
                document.documentElement.removeAttribute('data-et-theme');
            } else {
                document.documentElement.setAttribute('data-et-theme', t);
            }
        } catch (e) {
            // ignore
        }
        if (persist) {
            if (t === 'default') safeRemove(KEY_THEME);
            else safeSet(KEY_THEME, t);
        }
        return t;
    }

    function applyOriginalTypography(enabled, typographyKey, persist) {
        var on = !!enabled;
        try {
            if (on) {
                document.documentElement.setAttribute(TYPOGRAPHY_ATTR, 'original');
            } else {
                document.documentElement.removeAttribute(TYPOGRAPHY_ATTR);
            }
        } catch (e) {
            // ignore
        }
        if (persist) {
            if (on) safeSet(typographyKey, 'original');
            else safeRemove(typographyKey);
        }
        return on;
    }

    function applyFontSize(px, persist) {
        var v = Math.round(clamp(px, FONT_MIN, FONT_MAX));
        try {
            document.documentElement.style.setProperty('--et-reader-font-size', v + 'px');
        } catch (e) {
            // ignore
        }
        if (persist) safeSet(KEY_FONT, v);
        return v;
    }

    function clearFontSizeOverride() {
        try {
            document.documentElement.style.removeProperty('--et-reader-font-size');
        } catch (e) {
            // ignore
        }
        safeRemove(KEY_FONT);
    }

    function applyLineHeight(lh, persist) {
        var v = clamp(lh, LINE_MIN, LINE_MAX);
        // Keep one decimal.
        v = Math.round(v * 10) / 10;
        try {
            document.documentElement.style.setProperty('--et-reader-line-height', String(v));
        } catch (e) {
            // ignore
        }
        if (persist) safeSet(KEY_LINE, v);
        return v;
    }

    function clearLineHeightOverride() {
        try {
            document.documentElement.style.removeProperty('--et-reader-line-height');
        } catch (e) {
            // ignore
        }
        safeRemove(KEY_LINE);
    }

    function applyWidthPreset(idx, persist) {
        var i = clamp(idx, 0, WIDTH_PRESETS.length - 1);
        var preset = WIDTH_PRESETS[i];
        try {
            if (i === DEFAULT_WIDTH_INDEX) {
                document.documentElement.style.removeProperty('--et-reader-max-width-desktop');
            } else {
                document.documentElement.style.setProperty('--et-reader-max-width-desktop', preset.value);
            }
        } catch (e) {
            // ignore
        }
        if (persist) {
            if (i === DEFAULT_WIDTH_INDEX) safeRemove(KEY_WIDTH);
            else safeSet(KEY_WIDTH, preset.key);
        }
        return i;
    }

    function readNumber(key) {
        var raw = safeGet(key);
        if (!raw) return null;
        var n = Number(raw);
        return isFinite(n) ? n : null;
    }

    function updateActiveThemeUI(panel, theme) {
        if (!panel) return;
        var items = panel.querySelectorAll('.et-bg-item[data-et-theme]');
        for (var i = 0; i < items.length; i++) {
            var it = items[i];
            var t = it.getAttribute('data-et-theme') || 'default';
            var active = (t === theme);
            if (active) it.classList.add('et-active');
            else it.classList.remove('et-active');
            try {
                it.setAttribute('aria-pressed', active ? 'true' : 'false');
            } catch (e) {
                // ignore
            }
        }
    }

    onReady(function () {
        var panel = document.getElementById(PANEL_ID);
        if (!panel) return;

        var sizeValue = panel.querySelector('.et-font-size-value');
        var lineValue = panel.querySelector('.et-line-height-value');
        var widthValue = panel.querySelector('.et-width-value');
        var fontCut = panel.querySelector('.et-font-cut');
        var fontAdd = panel.querySelector('.et-font-add');
        var lineCut = panel.querySelector('.et-line-cut');
        var lineAdd = panel.querySelector('.et-line-add');
        var widthCut = panel.querySelector('.et-width-cut');
        var widthAdd = panel.querySelector('.et-width-add');
        var origBtn = panel.querySelector('.et-orig-btn');
        var resetBtn = panel.querySelector('.et-reset-btn');

        var typographyKey = getTypographyStorageKey();
        var currentTheme = safeGet(KEY_THEME) || 'default';
        var savedFont = readNumber(KEY_FONT);
        var savedLine = readNumber(KEY_LINE);
        var savedWidthKey = safeGet(KEY_WIDTH);
        var isOriginalTypography = safeGet(typographyKey) === 'original';

        var customFont = savedFont != null ? savedFont : null;
        var customLine = savedLine != null ? savedLine : null;
        var currentWidthIdx = findWidthIndex(savedWidthKey);
        if (currentWidthIdx < 0) currentWidthIdx = DEFAULT_WIDTH_INDEX;

        function getDisplayedTypography() {
            if (isOriginalTypography) {
                return sampleBodyTypography();
            }
            return {
                fontSize: customFont != null ? customFont : getDefaultFontSize(),
                lineHeight: customLine != null ? customLine : getDefaultLineHeight()
            };
        }

        function hasCustomOverrides() {
            return currentTheme !== 'default' ||
                isOriginalTypography ||
                customFont != null ||
                customLine != null ||
                currentWidthIdx !== DEFAULT_WIDTH_INDEX;
        }

        function syncControlUI() {
            var shown = getDisplayedTypography();
            var shownFont = shown.fontSize;
            var shownLine = shown.lineHeight;

            if (sizeValue) sizeValue.textContent = String(shownFont);
            if (lineValue) lineValue.textContent = String(shownLine);
            if (widthValue) widthValue.textContent = WIDTH_PRESETS[currentWidthIdx].label;

            if (fontCut) fontCut.disabled = (!isOriginalTypography && shownFont <= FONT_MIN);
            if (fontAdd) fontAdd.disabled = (!isOriginalTypography && shownFont >= FONT_MAX);
            if (lineCut) lineCut.disabled = (!isOriginalTypography && shownLine <= LINE_MIN);
            if (lineAdd) lineAdd.disabled = (!isOriginalTypography && shownLine >= LINE_MAX);
            if (widthCut) widthCut.disabled = (currentWidthIdx <= 0);
            if (widthAdd) widthAdd.disabled = (currentWidthIdx >= WIDTH_PRESETS.length - 1);

            if (origBtn) {
                if (isOriginalTypography) origBtn.classList.add('et-active');
                else origBtn.classList.remove('et-active');
                try {
                    origBtn.setAttribute('aria-pressed', isOriginalTypography ? 'true' : 'false');
                } catch (e) {
                    // ignore
                }
            }
            if (resetBtn) resetBtn.disabled = !hasCustomOverrides();
        }

        // Restore persisted preferences without writing back to localStorage during init.
        currentTheme = applyTheme(currentTheme, false);
        updateActiveThemeUI(panel, currentTheme);

        if (customFont != null) customFont = applyFontSize(customFont, false);
        if (customLine != null) customLine = applyLineHeight(customLine, false);
        isOriginalTypography = applyOriginalTypography(isOriginalTypography, typographyKey, false);
        currentWidthIdx = applyWidthPreset(currentWidthIdx, false);
        syncControlUI();

        // Keep displayed defaults synced when resizing across the 768px breakpoint.
        try {
            if (window.matchMedia) {
                var mq = window.matchMedia(NARROW_MEDIA);
                var onBreakpointChange = function () {
                    if (!isOriginalTypography && (customFont == null || customLine == null)) {
                        syncControlUI();
                    }
                };
                if (mq.addEventListener) mq.addEventListener('change', onBreakpointChange);
                else if (mq.addListener) mq.addListener(onBreakpointChange);
            }
        } catch (eMQ) {
            // ignore
        }

        function preserveReadingPosition(fn) {
            if (typeof fn !== 'function') return;
            try {
                if (typeof window.etPreserveReadingPosition === 'function') {
                    window.etPreserveReadingPosition(fn);
                    return;
                }
            } catch (ePP) {
                // ignore
            }
            fn();
        }

        // Theme buttons
        var bg = panel.querySelector('.et-bg');
        if (bg) {
            bg.addEventListener('click', function (e) {
                var target = e.target;
                if (!target) return;
                var btn = target.closest ? target.closest('.et-bg-item') : null;
                if (!btn) return;
                var t = btn.getAttribute('data-et-theme') || 'default';
                currentTheme = applyTheme(t, true);
                updateActiveThemeUI(panel, currentTheme);
                syncControlUI();
            });
        }

        // Font size controls
        if (fontCut) {
            fontCut.addEventListener('click', function () {
                preserveReadingPosition(function () {
                    var base = getDisplayedTypography().fontSize;
                    if (isOriginalTypography) {
                        isOriginalTypography = applyOriginalTypography(false, typographyKey, true);
                    }
                    customFont = applyFontSize(base - FONT_STEP, true);
                    syncControlUI();
                });
            });
        }
        if (fontAdd) {
            fontAdd.addEventListener('click', function () {
                preserveReadingPosition(function () {
                    var base = getDisplayedTypography().fontSize;
                    if (isOriginalTypography) {
                        isOriginalTypography = applyOriginalTypography(false, typographyKey, true);
                    }
                    customFont = applyFontSize(base + FONT_STEP, true);
                    syncControlUI();
                });
            });
        }

        // Line height controls
        if (lineCut) {
            lineCut.addEventListener('click', function () {
                preserveReadingPosition(function () {
                    var base = getDisplayedTypography().lineHeight;
                    if (isOriginalTypography) {
                        isOriginalTypography = applyOriginalTypography(false, typographyKey, true);
                    }
                    customLine = applyLineHeight(base - LINE_STEP, true);
                    syncControlUI();
                });
            });
        }
        if (lineAdd) {
            lineAdd.addEventListener('click', function () {
                preserveReadingPosition(function () {
                    var base = getDisplayedTypography().lineHeight;
                    if (isOriginalTypography) {
                        isOriginalTypography = applyOriginalTypography(false, typographyKey, true);
                    }
                    customLine = applyLineHeight(base + LINE_STEP, true);
                    syncControlUI();
                });
            });
        }

        // Reading column width controls (desktop)
        if (widthCut) {
            widthCut.addEventListener('click', function () {
                preserveReadingPosition(function () {
                    currentWidthIdx = applyWidthPreset(currentWidthIdx - 1, true);
                    syncControlUI();
                });
            });
        }
        if (widthAdd) {
            widthAdd.addEventListener('click', function () {
                preserveReadingPosition(function () {
                    currentWidthIdx = applyWidthPreset(currentWidthIdx + 1, true);
                    syncControlUI();
                });
            });
        }

        // Toggle original book typography (per-book persisted)
        if (origBtn) {
            origBtn.addEventListener('click', function () {
                preserveReadingPosition(function () {
                    isOriginalTypography = applyOriginalTypography(!isOriginalTypography, typographyKey, true);
                    syncControlUI();
                });
            });
        }

        // Reset all overrides to responsive comfort defaults
        if (resetBtn) {
            resetBtn.addEventListener('click', function () {
                preserveReadingPosition(function () {
                    currentTheme = applyTheme('default', true);
                    isOriginalTypography = applyOriginalTypography(false, typographyKey, true);
                    customFont = null;
                    customLine = null;
                    clearFontSizeOverride();
                    clearLineHeightOverride();
                    currentWidthIdx = applyWidthPreset(DEFAULT_WIDTH_INDEX, true);
                    updateActiveThemeUI(panel, currentTheme);
                    syncControlUI();
                });
            });
        }
    });
})();
