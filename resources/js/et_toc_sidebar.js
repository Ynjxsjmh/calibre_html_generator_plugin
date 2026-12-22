/* et-toc-sidebar */
(function () {
    'use strict';

    var SIDEBAR_ID = 'et-toc-sidebar';
    var SIDEBAR_BODY_ID = 'et-toc-sidebar-body';
    var TOP_ID = 'et-toc-top';
    var SETTINGS_PANEL_ID = 'et-reader-settings';

    var DEFAULT_WIDTH = 320;
    var COLLAPSED_WIDTH = 34;
    var MIN_WIDTH = 180;

    // Persisted UI state (localStorage)
    var KEY_TOC_WIDTH = 'et-toc-width';
    var KEY_TOC_SIDE = 'et-toc-side';
    var KEY_TOC_STATE = 'et-toc-state';
    var KEY_PAIR_HIGHLIGHT = 'et-pair-highlight-enabled';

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

    function readNumber(key) {
        var raw = safeGet(key);
        if (!raw) return null;
        var n = Number(raw);
        return isFinite(n) ? n : null;
    }

    function readBool(key) {
        var raw = safeGet(key);
        if (raw === null || raw === undefined) return null;
        var s = String(raw).toLowerCase();
        if (s === '1' || s === 'true' || s === 'yes' || s === 'on') return true;
        if (s === '0' || s === 'false' || s === 'no' || s === 'off') return false;
        return null;
    }

    function onReady(fn) {
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', fn);
        } else {
            fn();
        }
    }

    function normalizeText(s) {
        return (s || '').replace(/\s+/g, ' ').trim();
    }

    function closestAnchor(el) {
        if (!el) return null;
        if (el.closest) return el.closest('a');
        while (el && el.nodeType === 1) {
            if (el.tagName === 'A') return el;
            el = el.parentElement;
        }
        return null;
    }

    onReady(function () {
        var sidebar = document.getElementById(SIDEBAR_ID);
        if (!sidebar) return;

        var sidebarBody = document.getElementById(SIDEBAR_BODY_ID);
        var collapseBtn = document.getElementById('et-toc-collapse-btn');
        var sideBtn = document.getElementById('et-toc-side-btn');
        var highlightBtn = document.getElementById('et-toc-highlight-btn');
        var resizer = document.getElementById('et-toc-resizer');

        if (!resizer) {
            try {
                resizer = document.createElement('div');
                resizer.id = 'et-toc-resizer';
                resizer.className = 'et-toc-resizer';
                resizer.setAttribute('aria-hidden', 'true');
                sidebar.appendChild(resizer);
            } catch (e0) {
                // ignore
            }
        }

        // Reserve space for the fixed TOC sidebar using *padding* (not margins).
        // Using body margins here can create horizontal overflow/clipping when the reader column is centered.
        // Keep the original inline paddings so overlay mode can restore the ebook's defaults.
        var bodyInlinePL = '';
        var bodyInlinePR = '';
        try {
            if (document.body) {
                bodyInlinePL = document.body.style.paddingLeft || '';
                bodyInlinePR = document.body.style.paddingRight || '';
            }
        } catch (eInlinePad) {
            // ignore
        }

        var basePL = '0px';
        var basePR = '0px';
        var basePaddingDirty = true;

        function refreshBaseBodyPadding() {
            if (!document.body) return;
            basePaddingDirty = false;

            var oldPL = '';
            var oldPR = '';
            try {
                oldPL = document.body.style.paddingLeft || '';
                oldPR = document.body.style.paddingRight || '';
                // Temporarily reset to the ebook's original inline styles so computed values reflect the base CSS.
                document.body.style.paddingLeft = bodyInlinePL;
                document.body.style.paddingRight = bodyInlinePR;
            } catch (eResetPad) {
                // ignore
            }

            try {
                var cs0 = window.getComputedStyle(document.body);
                basePL = cs0.paddingLeft || '0px';
                basePR = cs0.paddingRight || '0px';
            } catch (ePad) {
                basePL = '0px';
                basePR = '0px';
            }

            try {
                document.body.style.paddingLeft = oldPL;
                document.body.style.paddingRight = oldPR;
            } catch (eRestorePad) {
                // ignore
            }
        }

        // Overlay mode should only apply to phone-like (narrow) *touch* screens.
        // Do NOT apply it to narrow desktop windows, otherwise the sidebar will overlap content.
        function isTouchLikeDevice() {
            try {
                if (window.matchMedia) {
                    if (window.matchMedia('(pointer: coarse)').matches) return true;
                    if (window.matchMedia('(hover: none)').matches) return true;
                }
            } catch (e0) {
                // ignore
            }
            try {
                if (navigator && typeof navigator.maxTouchPoints === 'number') {
                    return navigator.maxTouchPoints > 0;
                }
            } catch (e1) {
                // ignore
            }
            try {
                return ('ontouchstart' in window);
            } catch (e2) {
                return false;
            }
        }

        var readerEl = null;

        function getReaderElement() {
            if (readerEl && isNodeConnected(readerEl)) return readerEl;
            try {
                readerEl = document.getElementById('et-reader') || null;
            } catch (eRA) {
                readerEl = null;
            }
            return readerEl;
        }

        function getViewportWidth() {
            return (window.innerWidth || 0) ||
                (document.documentElement ? (document.documentElement.clientWidth || 0) : 0);
        }

        function getContentViewportWidth() {
            var cw = document.documentElement ? (document.documentElement.clientWidth || 0) : 0;
            return cw > 0 ? cw : getViewportWidth();
        }

        function getViewportHeight() {
            return (window.innerHeight || 0) ||
                (document.documentElement ? (document.documentElement.clientHeight || 0) : 0);
        }

        function getReaderWidth() {
            var reader = getReaderElement();
            if (!reader) return 0;
            try {
                var rect = reader.getBoundingClientRect();
                if (rect && isFinite(rect.width) && rect.width > 0) return rect.width;
            } catch (eRW) {
                // ignore
            }
            return reader.clientWidth || 0;
        }

        function getDevicePixelRatio() {
            try {
                var dpr = window.devicePixelRatio;
                return (typeof dpr === 'number' && isFinite(dpr) && dpr > 0) ? dpr : 1;
            } catch (eDPR) {
                return 1;
            }
        }

        function getReaderBounds() {
            // Horizontal band of the text column: respect body padding (which reserves space for
            // the fixed TOC sidebar even on older HTMLs without `#et-reader`) and intersect with
            // `#et-reader` when present so we never sample behind the sidebar or scrollbar.
            var width = getContentViewportWidth();
            var minX = 12;
            var maxX = Math.max(minX, width - 12);

            var bodyPL = 0;
            var bodyPR = 0;
            try {
                if (document.body) {
                    var bodyCS = window.getComputedStyle(document.body);
                    bodyPL = parsePx(bodyCS.paddingLeft);
                    bodyPR = parsePx(bodyCS.paddingRight);
                }
            } catch (eRB0) {
                bodyPL = 0;
                bodyPR = 0;
            }

            var left = clamp(Math.round(bodyPL), minX, maxX);
            var right = clamp(Math.round(width - bodyPR), minX, maxX);

            var reader = getReaderElement();
            if (reader) {
                try {
                    var r = reader.getBoundingClientRect();
                    if (r && isFinite(r.left) && isFinite(r.right) && r.right > r.left) {
                        left = Math.max(left, Math.round(r.left));
                        right = Math.min(right, Math.round(r.right));
                    }
                } catch (eRB1) {
                    // ignore
                }
            }

            if (right - left < 64) return { left: minX, right: maxX };
            return { left: left, right: right };
        }

        function isOverlayMode() {
            var w = 0;
            try {
                w = (window.innerWidth || 0);
            } catch (eW) {
                w = 0;
            }
            return w <= 768 && isTouchLikeDevice();
        }

        var tocIndex = null; // [{ tocId, href, top }]
        var tocIdToHref = null; // { tocId: href }
        var tocDirty = true;
        var activeTocId = null;
        var activeSidebarLink = null;
        var sidebarHrefMap = null; // { href: <a> }
        var rafPending = false;
        var lastReadingAnchor = null;
        var readingAnchorRafPending = false;
        var readingAnchorTimer = 0;
        var restoreGuardTimer = 0;
        var isRestoringViewport = false;
        var restoreToken = 0;
        var lastRestoredScrollY = null;
        var activeDragAnchor = null;
        var resizeSessionAnchor = null;
        var resizeSettleTimer = 0;
        var viewportW0 = 0;
        var viewportH0 = 0;
        var contentW0 = 0;
        var readerW0 = 0;
        var dpr0 = 1;
        var lastOverlayMode = false;
        var overlaySessionAnchor = null;
        var overlaySessionDirty = false;

        // Restore persisted state (do not write back during init).
        var savedSide = safeGet(KEY_TOC_SIDE);
        if (savedSide !== 'left' && savedSide !== 'right') savedSide = null;

        var savedState = safeGet(KEY_TOC_STATE);
        if (savedState !== 'collapsed' && savedState !== 'expanded') savedState = null;

        var savedWidth = readNumber(KEY_TOC_WIDTH);

        var savedHighlight = readBool(KEY_PAIR_HIGHLIGHT);
        if (savedHighlight !== null) {
            window.etHighlightEnabled = savedHighlight;
        }

        function setCollapseButtonLabel(collapsed) {
            if (!collapseBtn) return;
            // Match the html_generator implementation: keep the label intact and
            // let the narrow collapsed width naturally wrap CJK text (e.g. "目录" -> "目/录").
            collapseBtn.textContent = collapsed ? '目录' : '收起';
        }

        function isHighlightEnabled() {
            if (!highlightBtn) return true;
            return highlightBtn.getAttribute('data-et-highlight-enabled') !== 'false';
        }

        function setHighlightButtonLabel() {
            if (!highlightBtn) return;
            var enabled = isHighlightEnabled();
            var label = enabled ? '禁用' : '启用';
            // Same as collapse button: rely on wrapping instead of injecting '\n'.
            highlightBtn.textContent = label;
        }

        function clamp(n, lo, hi) {
            if (n < lo) return lo;
            if (n > hi) return hi;
            return n;
        }

        function raf(cb) {
            var fn = window.requestAnimationFrame || function (f) { return setTimeout(f, 16); };
            return fn(cb);
        }

        function clearTimer(timerId) {
            if (!timerId) return 0;
            try {
                window.clearTimeout(timerId);
            } catch (eT) {
                // ignore
            }
            return 0;
        }

        function getScrollX() {
            return window.scrollX || window.pageXOffset || 0;
        }

        function getScrollY() {
            return window.scrollY || window.pageYOffset || 0;
        }

        function parsePx(v) {
            var n = parseFloat(v || '0');
            return isFinite(n) ? n : 0;
        }

        function isNodeConnected(node) {
            if (!node) return false;
            try {
                if (node.isConnected) return true;
            } catch (eNC0) {
                // ignore
            }
            try {
                return !!(document.documentElement && document.documentElement.contains(node));
            } catch (eNC1) {
                return false;
            }
        }

        function isIgnoredAnchorElement(el) {
            if (!el) return true;
            var cur = el;
            var depth = 0;
            while (cur && cur.nodeType === 1 && cur !== document.body && cur !== document.documentElement && depth++ < 16) {
                if (cur === sidebar) return true;
                if (cur.id === SIDEBAR_ID || cur.id === SETTINGS_PANEL_ID) return true;
                try {
                    var pos = window.getComputedStyle(cur).position || '';
                    if (pos === 'fixed' || pos === 'sticky') return true;
                } catch (eIA1) {
                    // ignore
                }
                cur = cur.parentElement;
            }
            return false;
        }

        function isIgnoredAnchorNode(node) {
            if (!node) return true;
            if (node.nodeType === 1) return isIgnoredAnchorElement(node);
            return isIgnoredAnchorElement(node.parentElement || null);
        }

        function snapToVisibleCharOffset(text, offset) {
            var s = text || '';
            var len = s.length;
            if (!len) return -1;
            var idx = clamp(typeof offset === 'number' ? offset : 0, 0, len - 1);
            if (!/\s/.test(s.charAt(idx))) return idx;
            for (var d = 1; d < len; d++) {
                if (idx + d < len && !/\s/.test(s.charAt(idx + d))) return idx + d;
                if (idx - d >= 0 && !/\s/.test(s.charAt(idx - d))) return idx - d;
            }
            return -1;
        }

        function resolveTextPosition(node, offset) {
            if (!node) return null;

            if (node.nodeType === 3) {
                var visibleOffset = snapToVisibleCharOffset(node.nodeValue || '', offset);
                if (visibleOffset < 0) return null;
                return { node: node, offset: visibleOffset };
            }

            return null;
        }

        function getCaretTextPositionAtPoint(x, y) {
            var node = null;
            var offset = 0;

            try {
                if (document.caretPositionFromPoint) {
                    var pos = document.caretPositionFromPoint(x, y);
                    if (pos) {
                        node = pos.offsetNode;
                        offset = pos.offset;
                    }
                } else if (document.caretRangeFromPoint) {
                    var range = document.caretRangeFromPoint(x, y);
                    if (range) {
                        node = range.startContainer;
                        offset = range.startOffset;
                    }
                }
            } catch (eCP) {
                node = null;
            }

            var resolved = resolveTextPosition(node, offset);
            if (!resolved) return null;
            if (isIgnoredAnchorNode(resolved.node)) return null;
            return resolved;
        }

        function getReadingSampleXs() {
            var width = getContentViewportWidth();
            if (!width) return [24];

            var minX = 12;
            var maxX = Math.max(12, width - 12);

            if (isOverlayMode() && !isCollapsed()) {
                var overlaySide = sidebar.getAttribute('data-et-toc-side') || 'left';
                var overlayWidth = getSidebarWidthPx();
                var visibleLeft = minX;
                var visibleRight = maxX;

                if (overlaySide === 'right') {
                    visibleRight = clamp(Math.round(width - overlayWidth - 12), minX, maxX);
                } else {
                    visibleLeft = clamp(Math.round(overlayWidth + 12), minX, maxX);
                }

                if (visibleRight - visibleLeft < 24) return [];

                var overlayXs = [];
                function pushOverlayX(val) {
                    for (var oi = 0; oi < overlayXs.length; oi++) {
                        if (Math.abs(overlayXs[oi] - val) < 2) return;
                    }
                    overlayXs.push(val);
                }

                pushOverlayX(clamp(Math.round(visibleLeft + 12), visibleLeft, visibleRight));
                pushOverlayX(clamp(Math.round(visibleLeft + 56), visibleLeft, visibleRight));
                pushOverlayX(clamp(Math.round((visibleLeft + visibleRight) / 2), visibleLeft, visibleRight));
                pushOverlayX(clamp(Math.round(visibleRight - 20), visibleLeft, visibleRight));
                return overlayXs;
            }

            // Prefer the left side of the reading column (start of each line), with center/right
            // fallbacks for centered headings, indented quotes, or images.
            var bounds = getReaderBounds();
            var left = clamp(Math.round(bounds.left + 12), minX, maxX);
            var leftMid = clamp(Math.round(bounds.left + 48), minX, maxX);
            var leftWide = clamp(Math.round(bounds.left + 96), minX, maxX);
            var right = clamp(Math.round(bounds.right - 16), minX, maxX);
            var center = clamp(Math.round((left + right) / 2), minX, maxX);

            var xs = [];
            function pushX(val) {
                for (var i = 0; i < xs.length; i++) {
                    if (Math.abs(xs[i] - val) < 2) return;
                }
                xs.push(val);
            }

            pushX(left);
            pushX(leftMid);
            pushX(leftWide);
            pushX(center);
            pushX(right);
            return xs;
        }

        function getReadingSampleYs() {
            var viewportH = getViewportHeight();
            var ys = [4, 12, 20, 30, 42, 56, 72, 92, 116, 144];
            var out = [];
            for (var i = 0; i < ys.length; i++) {
                if (viewportH && ys[i] > viewportH - 8) continue;
                out.push(ys[i]);
            }
            return out.length ? out : [8];
        }

        function getElementRole(el) {
            if (!el || !el.classList) return '';
            if (el.classList.contains('et-src')) return 'et-src';
            if (el.classList.contains('et-tr')) return 'et-tr';
            return '';
        }

        function computeBlockTextOffset(block, targetNode, targetOffset) {
            if (!block || !targetNode || targetNode.nodeType !== 3) return -1;
            try {
                if (!block.contains(targetNode)) return -1;
                var walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT, null, false);
                var total = 0;
                var steps = 0;
                var cur;
                while ((cur = walker.nextNode()) && steps++ < 500) {
                    if (cur === targetNode) {
                        var len = (cur.nodeValue || '').length;
                        return total + clamp(typeof targetOffset === 'number' ? targetOffset : 0, 0, len);
                    }
                    total += (cur.nodeValue || '').length;
                }
            } catch (eBO) {
                // ignore
            }
            return -1;
        }

        function resolveBlockTextOffset(block, blockTextOffset) {
            if (!block || typeof blockTextOffset !== 'number' || blockTextOffset < 0) return null;
            try {
                var walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT, null, false);
                var remaining = blockTextOffset;
                var steps = 0;
                var lastNonWsNode = null;
                var lastNonWsOffset = 0;
                var cur;
                while ((cur = walker.nextNode()) && steps++ < 500) {
                    var text = cur.nodeValue || '';
                    var len = text.length;
                    if (len > 0) {
                        var snapped = snapToVisibleCharOffset(text, Math.min(remaining, len - 1));
                        if (snapped >= 0) {
                            lastNonWsNode = cur;
                            lastNonWsOffset = snapped;
                        }
                    }
                    if (remaining < len || (remaining === len && len > 0)) {
                        var idx = snapToVisibleCharOffset(text, remaining);
                        if (idx >= 0) return { node: cur, offset: idx };
                    }
                    remaining -= len;
                }
                if (lastNonWsNode) {
                    return { node: lastNonWsNode, offset: lastNonWsOffset };
                }
            } catch (eRB2) {
                // ignore
            }
            return null;
        }

        function buildScrollFallbackAnchor(viewportY) {
            return {
                node: null,
                offset: 0,
                blockTextOffset: -1,
                element: null,
                etUid: '',
                etRole: '',
                elementId: '',
                viewportY: typeof viewportY === 'number' ? viewportY : 0,
                elementViewportY: null,
                scrollX: getScrollX(),
                scrollY: getScrollY(),
                isScrollFallback: true
            };
        }

        function buildReadingAnchor(node, offset, element, viewportY, elementViewportY) {
            if (!node && !element) return null;
            var anchorElement = element || (node ? (node.nodeType === 1 ? node : node.parentElement) : null);
            if (anchorElement && isIgnoredAnchorElement(anchorElement)) return null;

            var elTop = (typeof elementViewportY === 'number' && isFinite(elementViewportY))
                ? elementViewportY
                : null;
            if (elTop === null && anchorElement) {
                try {
                    var elRect = anchorElement.getBoundingClientRect();
                    if (elRect && isFinite(elRect.top)) elTop = elRect.top;
                } catch (eBA0) {
                    elTop = null;
                }
            }

            var etUid = '';
            var elementId = '';
            try {
                if (anchorElement && anchorElement.getAttribute) {
                    etUid = anchorElement.getAttribute('data-et-uid') || '';
                }
                if (anchorElement && anchorElement.id) {
                    elementId = anchorElement.id;
                }
            } catch (eBA1) {
                etUid = '';
                elementId = '';
            }

            var textOff = (node && anchorElement) ? computeBlockTextOffset(anchorElement, node, offset) : -1;

            return {
                node: node || null,
                offset: typeof offset === 'number' ? offset : 0,
                blockTextOffset: textOff,
                element: anchorElement || null,
                etUid: etUid,
                etRole: getElementRole(anchorElement),
                elementId: elementId,
                viewportY: viewportY,
                elementViewportY: elTop,
                scrollX: getScrollX(),
                scrollY: getScrollY(),
                isScrollFallback: false
            };
        }

        function captureVisibleHashTargetAnchor() {
            var h = location.hash || '';
            if (!h || h.charAt(0) !== '#') return null;
            if (h.indexOf('#toc_') === 0) return null;

            var target = document.getElementById(h.slice(1));
            if (!target || isIgnoredAnchorElement(target)) return null;

            var rect = null;
            try {
                rect = target.getBoundingClientRect();
            } catch (eHT0) {
                rect = null;
            }
            if (!rect || !isFinite(rect.top)) return null;

            var viewportH = getViewportHeight();
            if (rect.bottom < -4) return null;
            if (viewportH && rect.top > viewportH * 0.65) return null;

            return buildReadingAnchor(null, 0, target, rect.top, rect.top);
        }

        var CONTENT_BLOCK_TAGS = {
            P: 1, LI: 1, BLOCKQUOTE: 1, DD: 1, DT: 1, TD: 1, TH: 1, PRE: 1,
            H1: 1, H2: 1, H3: 1, H4: 1, H5: 1, H6: 1, FIGCAPTION: 1, TR: 1
        };

        var WRAPPER_TAGS = {
            DIV: 1, SECTION: 1, ARTICLE: 1, MAIN: 1, HEADER: 1, FOOTER: 1, FIGURE: 1
        };

        var BLOCK_CHILD_SELECTOR = 'p,div,h1,h2,h3,h4,h5,h6,ul,ol,li,blockquote,pre,table,section,article,main';

        function isEtContentBlock(el) {
            return !!(el && el.nodeType === 1 && el.hasAttribute && el.hasAttribute('data-et-uid'));
        }

        function isReadingContainerElement(el) {
            // Structural wrappers (body, #et-reader, chapter .et-epub-body, layout wrapper divs
            // containing block children) are not reading anchors: their top sits at the start of
            // the document or chapter, so anchoring on them jumps the viewport upward.
            if (!el || el.nodeType !== 1) return true;
            if (el === document.body || el === document.documentElement) return true;
            if (el.tagName === 'BODY' || el.tagName === 'HTML') return true;
            if (el.id === 'et-reader' || el.id === TOP_ID || el.id === SIDEBAR_ID || el.id === SETTINGS_PANEL_ID) {
                return true;
            }
            if (el.classList && el.classList.contains('et-epub-body')) return true;
            if (isEtContentBlock(el)) return false;
            if (CONTENT_BLOCK_TAGS[el.tagName]) return false;
            if (WRAPPER_TAGS[el.tagName]) {
                try {
                    if (el.querySelector && el.querySelector(BLOCK_CHILD_SELECTOR)) return true;
                } catch (eRC1) {
                    return true;
                }
            }
            return false;
        }

        function isUsableAnchorElement(el) {
            if (!el || el.nodeType !== 1) return false;
            if (isIgnoredAnchorElement(el)) return false;
            if (isReadingContainerElement(el)) return false;
            var rect = null;
            try {
                rect = el.getBoundingClientRect();
            } catch (eUA) {
                return false;
            }
            return !!rect && (rect.width > 0 || rect.height > 0);
        }

        function findContentBlock(node) {
            // Walk up to the owning content block. Prefer an ancestor with `data-et-uid`
            // (stable bilingual paragraph/heading), then the nearest content block tag or leaf div.
            var el = node ? (node.nodeType === 1 ? node : node.parentElement) : null;
            var firstBlock = null;
            var depth = 0;
            while (el && el !== document.body && el !== document.documentElement && depth++ < 14) {
                if (isIgnoredAnchorElement(el)) return null;
                if (isEtContentBlock(el) && isUsableAnchorElement(el)) return el;
                if (!firstBlock && (CONTENT_BLOCK_TAGS[el.tagName] || WRAPPER_TAGS[el.tagName])) {
                    if (isUsableAnchorElement(el)) firstBlock = el;
                }
                el = el.parentElement;
            }
            return firstBlock;
        }

        function selectAnchorElement(el) {
            var block = findContentBlock(el);
            if (block) return block;
            if (el && el.nodeType === 1 && isUsableAnchorElement(el)) return el;
            return null;
        }

        function createTextRangeFromPos(node, offset) {
            if (!node || !isNodeConnected(node)) return null;

            var text = node.nodeValue || '';
            var len = text.length;
            if (!len) return null;

            var start = snapToVisibleCharOffset(text, offset);
            if (start < 0) return null;

            var range = document.createRange();
            range.setStart(node, start);
            range.setEnd(node, Math.min(start + 1, len));
            return range;
        }

        function getRectFromRange(range) {
            if (!range) return null;
            try {
                var rects = range.getClientRects();
                for (var i = 0; i < rects.length; i++) {
                    var r = rects[i];
                    if (r && (r.height > 0 || r.width > 0)) return r;
                }
            } catch (eGR0) {
                // ignore
            }
            try {
                var rect = range.getBoundingClientRect();
                if (rect && (rect.height > 0 || rect.width > 0)) return rect;
            } catch (eGR1) {
                // ignore
            }
            return null;
        }

        function captureReadingAnchor() {
            if (!document.body) return null;

            var xs = getReadingSampleXs();
            var ys = getReadingSampleYs();
            var viewportH = getViewportHeight();
            if (!xs.length) return buildScrollFallbackAnchor(0);

            var clippedTextFallback = null;
            var elementFallback = null;

            for (var i = 0; i < ys.length; i++) {
                var y = ys[i];
                for (var j = 0; j < xs.length; j++) {
                    var x = xs[j];
                    var pos = getCaretTextPositionAtPoint(x, y);
                    if (pos) {
                        var block = selectAnchorElement(pos.node);
                        if (block) {
                            var charRect = getRectFromRange(createTextRangeFromPos(pos.node, pos.offset));
                            if (charRect && isFinite(charRect.top) && isFinite(charRect.bottom)) {
                                var charH = Math.max(12, charRect.bottom - charRect.top);
                                var nearProbe = charRect.top <= y + charH && charRect.bottom >= y - charH;
                                var inViewport = charRect.bottom >= 1 && (!viewportH || charRect.top <= viewportH - 4);
                                if (nearProbe && inViewport) {
                                    // Record the exact measured rect.top (never the probe y) so
                                    // capture -> restore has zero systematic bias.
                                    var textAnchor = buildReadingAnchor(pos.node, pos.offset, block, charRect.top);
                                    if (textAnchor) {
                                        if (charRect.top >= -2) return textAnchor;
                                        if (!clippedTextFallback) clippedTextFallback = textAnchor;
                                    }
                                }
                            }
                        }
                    }

                    if (!elementFallback) {
                        var el = null;
                        try {
                            el = document.elementFromPoint(x, y);
                        } catch (eEF) {
                            el = null;
                        }
                        if (el && !isIgnoredAnchorElement(el) && el !== document.documentElement && el !== document.body) {
                            var elBlock = selectAnchorElement(el);
                            if (elBlock) {
                                var elRect = null;
                                try {
                                    elRect = elBlock.getBoundingClientRect();
                                } catch (eEF1) {
                                    elRect = null;
                                }
                                if (elRect && isFinite(elRect.top) && elRect.bottom >= 1 && (!viewportH || elRect.top <= viewportH - 4)) {
                                    elementFallback = buildReadingAnchor(null, 0, elBlock, elRect.top, elRect.top);
                                }
                            }
                        }
                    }
                }
            }

            return clippedTextFallback || elementFallback || buildScrollFallbackAnchor(0);
        }

        function resolveAnchorElement(anchor) {
            if (!anchor) return null;
            if (anchor.element && isNodeConnected(anchor.element) && !isIgnoredAnchorElement(anchor.element)) {
                return anchor.element;
            }
            var found = null;
            try {
                if (anchor.etUid) {
                    var safeUid = String(anchor.etUid).replace(/["\\]/g, '\\$&');
                    var sel = (anchor.etRole ? ('.' + anchor.etRole) : '') + '[data-et-uid="' + safeUid + '"]';
                    found = document.querySelector(sel) || document.querySelector('[data-et-uid="' + safeUid + '"]');
                }
                if (!found && anchor.elementId) {
                    found = document.getElementById(anchor.elementId);
                }
            } catch (eRE) {
                found = null;
            }
            if (found && !isIgnoredAnchorElement(found)) {
                anchor.element = found;
                return found;
            }
            return null;
        }

        function getAnchorPosition(anchor) {
            if (!anchor || anchor.isScrollFallback) return null;

            var el = resolveAnchorElement(anchor);

            if (anchor.node || anchor.blockTextOffset >= 0) {
                var textPos = null;
                if (anchor.node && isNodeConnected(anchor.node) && !isIgnoredAnchorNode(anchor.node)) {
                    textPos = { node: anchor.node, offset: anchor.offset };
                } else if (el && anchor.blockTextOffset >= 0) {
                    textPos = resolveBlockTextOffset(el, anchor.blockTextOffset);
                    if (textPos) {
                        anchor.node = textPos.node;
                        anchor.offset = textPos.offset;
                    }
                }
                if (textPos) {
                    var rangeRect = null;
                    try {
                        rangeRect = getRectFromRange(createTextRangeFromPos(textPos.node, textPos.offset));
                    } catch (eAP0) {
                        rangeRect = null;
                    }
                    if (rangeRect && isFinite(rangeRect.top)) {
                        return {
                            top: rangeRect.top,
                            bottom: rangeRect.bottom,
                            targetY: typeof anchor.viewportY === 'number' ? anchor.viewportY : 0
                        };
                    }
                }
            }

            if (!el && anchor.node && isNodeConnected(anchor.node)) {
                el = anchor.node.parentElement || null;
            }
            if (!el || !isNodeConnected(el) || isIgnoredAnchorElement(el)) return null;
            try {
                var box = el.getBoundingClientRect();
                if (!box || !isFinite(box.top)) return null;
                var boxTargetY = (typeof anchor.elementViewportY === 'number' && isFinite(anchor.elementViewportY))
                    ? anchor.elementViewportY
                    : (typeof anchor.viewportY === 'number' ? anchor.viewportY : 0);
                return {
                    top: box.top,
                    bottom: box.bottom,
                    targetY: boxTargetY
                };
            } catch (eAP1) {
                return null;
            }
        }

        function getMaxScrollY() {
            try {
                var scroller = document.scrollingElement || document.documentElement;
                return Math.max(0, scroller.scrollHeight - getViewportHeight());
            } catch (eMS) {
                return -1;
            }
        }

        function isBaselineAnchorFresh(anchor, allowZoomShift) {
            if (!anchor) return false;
            if (!anchor.isScrollFallback && !getAnchorPosition(anchor)) return false;
            if (!isFinite(anchor.scrollY)) return false;

            var curY = getScrollY();
            if (Math.abs(curY - anchor.scrollY) <= 48) return true;

            // During browser zoom (devicePixelRatio change), the browser rescales CSS pixels
            // and may shift scrollY by >48px before `resize` fires. Trust the pre-zoom anchor.
            if (allowZoomShift && !anchor.isScrollFallback) return true;

            // When widening a window near the end of the document, the browser may clamp scrollY
            // downward to the new maxScrollY before the resize event fires; the baseline is still valid.
            var maxY = getMaxScrollY();
            if (maxY >= 0 && curY >= maxY - 2 && anchor.scrollY >= curY) return true;

            return false;
        }

        function scrollInstant(x, y) {
            try {
                window.scrollTo({ left: x, top: y, behavior: 'instant' });
                return true;
            } catch (eSI0) {
                try {
                    window.scrollTo({ left: x, top: y, behavior: 'auto' });
                    return true;
                } catch (eSI1) {
                    try {
                        window.scrollTo(x, y);
                        return true;
                    } catch (eSI2) {
                        return false;
                    }
                }
            }
        }

        function beginRestoreGuard() {
            isRestoringViewport = true;
            readingAnchorTimer = clearTimer(readingAnchorTimer);
            restoreGuardTimer = clearTimer(restoreGuardTimer);
            try {
                restoreGuardTimer = window.setTimeout(function () {
                    isRestoringViewport = false;
                    lastRestoredScrollY = null;
                    restoreGuardTimer = 0;
                }, 180);
            } catch (eRG) {
                isRestoringViewport = false;
                lastRestoredScrollY = null;
            }
        }

        function cancelRestoreGuard() {
            isRestoringViewport = false;
            lastRestoredScrollY = null;
            restoreGuardTimer = clearTimer(restoreGuardTimer);
            restoreToken += 1;
        }

        function clearResizeSession() {
            resizeSessionAnchor = null;
            resizeSettleTimer = clearTimer(resizeSettleTimer);
        }

        function scheduleResizeSettle() {
            resizeSettleTimer = clearTimer(resizeSettleTimer);
            try {
                resizeSettleTimer = window.setTimeout(function () {
                    resizeSettleTimer = 0;
                    if (resizeSessionAnchor) {
                        // Keep the settled session anchor as the baseline instead of re-sampling:
                        // repeated resizes without scrolling stay pinned to the exact same text
                        // with zero cumulative drift.
                        if (!lastReadingAnchor || lastReadingAnchor === resizeSessionAnchor) {
                            lastReadingAnchor = resizeSessionAnchor;
                        }
                        resizeSessionAnchor = null;
                    }
                    if (!lastReadingAnchor) {
                        scheduleDelayedBaselineAnchorCapture(0);
                    }
                }, 420);
            } catch (eRZ) {
                resizeSessionAnchor = null;
            }
        }

        function restoreReadingAnchor(anchor) {
            if (!anchor) return false;
            restoreToken += 1;
            return restoreReadingAnchorStep(anchor, 0, restoreToken);
        }

        function restoreReadingAnchorStep(anchor, pass, token) {
            if (!anchor || token !== restoreToken) return false;

            var pos = getAnchorPosition(anchor);
            if (!pos) {
                if (pass > 0) return false;
                var fallbackX = isFinite(anchor.scrollX) ? anchor.scrollX : getScrollX();
                var fallbackY = isFinite(anchor.scrollY) ? anchor.scrollY : getScrollY();
                if (fallbackY < 0) fallbackY = 0;

                beginRestoreGuard();
                var fallbackOk = scrollInstant(fallbackX, fallbackY);
                if (fallbackOk) {
                    lastRestoredScrollY = getScrollY();
                    anchor.scrollX = getScrollX();
                    anchor.scrollY = lastRestoredScrollY;
                }
                return fallbackOk;
            }

            var delta = pos.top - pos.targetY;
            if (!isFinite(delta)) return false;

            var tolerance = pass ? 1.5 : 0.75;
            if (Math.abs(delta) <= tolerance) {
                anchor.scrollX = getScrollX();
                anchor.scrollY = getScrollY();
                if (pass === 0) {
                    raf(function () {
                        restoreReadingAnchorStep(anchor, 1, token);
                    });
                }
                return true;
            }

            var scrollY = getScrollY();
            var nextY = scrollY + delta;
            if (nextY < 0) nextY = 0;
            var maxY = getMaxScrollY();
            if (maxY >= 0 && nextY > maxY) nextY = maxY;
            if (Math.abs(nextY - scrollY) < 0.5) {
                anchor.scrollX = getScrollX();
                anchor.scrollY = scrollY;
                return true;
            }

            beginRestoreGuard();
            var ok = scrollInstant(getScrollX(), nextY);
            if (ok) {
                lastRestoredScrollY = getScrollY();
                anchor.scrollX = getScrollX();
                anchor.scrollY = lastRestoredScrollY;
                if (pass < 2) {
                    raf(function () {
                        restoreReadingAnchorStep(anchor, pass + 1, token);
                    });
                }
            }
            return ok;
        }

        function scheduleBaselineAnchorCapture() {
            if (readingAnchorRafPending || isRestoringViewport || resizeSessionAnchor || activeDragAnchor) return;
            readingAnchorRafPending = true;
            raf(function () {
                readingAnchorRafPending = false;
                if (isRestoringViewport || resizeSessionAnchor || activeDragAnchor) return;
                var anchor = captureReadingAnchor();
                if (anchor) lastReadingAnchor = anchor;
            });
        }

        function scheduleDelayedBaselineAnchorCapture(delay) {
            readingAnchorTimer = clearTimer(readingAnchorTimer);
            try {
                readingAnchorTimer = window.setTimeout(function () {
                    readingAnchorTimer = 0;
                    scheduleBaselineAnchorCapture();
                }, delay || 0);
            } catch (eRC) {
                scheduleBaselineAnchorCapture();
            }
        }

        function startOverlaySession(anchor) {
            overlaySessionAnchor = anchor || null;
            overlaySessionDirty = false;
        }

        function markOverlaySessionDirty() {
            if (!overlaySessionAnchor) return;
            overlaySessionDirty = true;
        }

        function clearOverlaySession() {
            overlaySessionAnchor = null;
            overlaySessionDirty = false;
        }

        function runWithPreservedReadingPosition(action, preferredAnchor) {
            if (typeof action !== 'function') return;

            var anchor = preferredAnchor || null;
            if (!anchor && isOverlayMode() && !isCollapsed()) {
                anchor = captureVisibleHashTargetAnchor();
            }
            if (!anchor) anchor = captureReadingAnchor() || lastReadingAnchor;
            clearResizeSession();
            action();

            if (anchor) {
                if (!anchor.isScrollFallback) lastReadingAnchor = anchor;
                // Restore synchronously before the first paint to prevent a 1-frame jump;
                // restoreReadingAnchor still runs rAF follow-up verification passes if needed.
                restoreReadingAnchor(anchor);
            } else {
                scheduleDelayedBaselineAnchorCapture(0);
            }
        }

        // Expose a hook so sibling modules (e.g. et_reader_settings.js font/line-height changes)
        // can reuse the same character-level anchor preservation.
        try {
            window.etPreserveReadingPosition = function (action) {
                runWithPreservedReadingPosition(function () {
                    if (typeof action === 'function') action();
                    readerW0 = getReaderWidth();
                    markTocDirty();
                    scheduleActiveUpdate();
                });
            };
        } catch (eExpose) {
            // ignore
        }

        function markTocDirty() {
            tocDirty = true;
        }

        function rebuildTocIndex() {
            tocDirty = false;
            tocIndex = [];
            tocIdToHref = Object.create(null);

            var top = document.getElementById(TOP_ID);
            if (!top) return;

            var links = top.querySelectorAll('a[id^="toc_"][href^="#"]');
            for (var i = 0; i < links.length; i++) {
                var a = links[i];
                var tocId = a.getAttribute('id');
                var href = a.getAttribute('href') || '';
                if (!tocId || href.charAt(0) !== '#') continue;
                var targetId = href.slice(1);
                if (!targetId) continue;
                var target = document.getElementById(targetId);
                if (!target) continue;
                var topPx = 0;
                try {
                    topPx = target.getBoundingClientRect().top + window.scrollY;
                } catch (e2) {
                    topPx = 0;
                }
                tocIdToHref[tocId] = href;
                tocIndex.push({ tocId: tocId, href: href, top: topPx });
            }

            tocIndex.sort(function (x, y) { return x.top - y.top; });
        }

        function ensureTocIndex() {
            if (!tocIndex || tocDirty) rebuildTocIndex();
        }

        function scheduleActiveUpdate() {
            // If the sidebar TOC is hidden (collapsed), there is nothing visible to sync.
            // Skipping work here avoids scroll-jank on mobile.
            try {
                if (sidebar.getAttribute('data-et-toc-state') === 'collapsed') return;
            } catch (e0) {
                // ignore
            }

            if (rafPending) return;
            rafPending = true;
            raf(function () {
                rafPending = false;
                updateActiveFromScroll();
            });
        }

        function getSidebarWidthPx() {
            try {
                var w = sidebar.getBoundingClientRect().width;
                if (w && w > 0) return Math.round(w);
            } catch (eW) {
                // ignore
            }
            var collapsed = sidebar.getAttribute('data-et-toc-state') === 'collapsed';
            return collapsed ? COLLAPSED_WIDTH : DEFAULT_WIDTH;
        }

        function setSidebarWidthPx(px) {
            try {
                sidebar.style.setProperty('--et-toc-width', px + 'px');
            } catch (eS) {
                // ignore
            }
        }

        function applyBodyOffset() {
            if (!document.body) return;

            if (basePaddingDirty) refreshBaseBodyPadding();

            // On mobile devices, let the TOC overlay.
            // When *collapsed* in overlay mode, reserve a tiny gutter so the header buttons
            // don't cover the first characters of the text.
            if (isOverlayMode()) {
                try {
                    sidebar.setAttribute('data-et-toc-overlay', '1');
                } catch (eOA) {
                    // ignore
                }

                var oSide = sidebar.getAttribute('data-et-toc-side') || 'left';
                var oCollapsed = sidebar.getAttribute('data-et-toc-state') === 'collapsed';

                try {
                    if (oCollapsed) {
                        if (oSide === 'right') {
                            document.body.style.setProperty(
                                'padding-right',
                                'calc(' + basePR + ' + ' + COLLAPSED_WIDTH + 'px)',
                                'important'
                            );
                            document.body.style.setProperty('padding-left', bodyInlinePL, '');
                        } else {
                            document.body.style.setProperty(
                                'padding-left',
                                'calc(' + basePL + ' + ' + COLLAPSED_WIDTH + 'px)',
                                'important'
                            );
                            document.body.style.setProperty('padding-right', bodyInlinePR, '');
                        }
                    } else {
                        document.body.style.setProperty('padding-left', bodyInlinePL, '');
                        document.body.style.setProperty('padding-right', bodyInlinePR, '');
                    }
                } catch (ePad0) {
                    // ignore
                }
                readerW0 = getReaderWidth();
                return;
            }

            try {
                sidebar.removeAttribute('data-et-toc-overlay');
            } catch (eOR) {
                // ignore
            }

            var side = sidebar.getAttribute('data-et-toc-side') || 'left';
            var w = getSidebarWidthPx();
            try {
                if (side === 'right') {
                    document.body.style.setProperty('padding-right', 'calc(' + basePR + ' + ' + w + 'px)', 'important');
                    document.body.style.setProperty('padding-left', basePL, 'important');
                } else {
                    document.body.style.setProperty('padding-left', 'calc(' + basePL + ' + ' + w + 'px)', 'important');
                    document.body.style.setProperty('padding-right', basePR, 'important');
                }
            } catch (ePad1) {
                // ignore
            }
            readerW0 = getReaderWidth();
        }

        function setCollapsed(collapsed) {
            sidebar.setAttribute('data-et-toc-state', collapsed ? 'collapsed' : 'expanded');
            setCollapseButtonLabel(collapsed);
            setHighlightButtonLabel();
            // Hide the side-switch button in collapsed state (compact rail).
            // Use inline style to win over any ebook CSS.
            if (sideBtn) sideBtn.style.display = collapsed ? 'none' : '';
            applyBodyOffset();
            if (!collapsed) ensureSidebarToc();
            markTocDirty();
            scheduleActiveUpdate();
        }

        function setSide(side) {
            sidebar.setAttribute('data-et-toc-side', side === 'right' ? 'right' : 'left');
            if (sideBtn) sideBtn.textContent = (side === 'right') ? '左侧' : '右侧';
            applyBodyOffset();
            // Width typically unchanged, but keep the index fresh for safety.
            markTocDirty();
            scheduleActiveUpdate();
        }

        // Resizable width (pointer/mouse drag)
        if (resizer) {
            var startResizeDrag = function (e, isPointer) {
                try {
                    if (e && typeof e.button === 'number' && e.button !== 0) return;
                } catch (ignoreBtn) {
                    // ignore
                }

                if (sidebar.getAttribute('data-et-toc-state') === 'collapsed') {
                    try {
                        e.preventDefault();
                        e.stopPropagation();
                    } catch (eCollapsed) {
                        // ignore
                    }
                    return;
                }

                var pointerId = (isPointer && e && typeof e.pointerId === 'number') ? e.pointerId : null;
                var startX = e.clientX;
                var startWidth = getSidebarWidthPx();
                var side = sidebar.getAttribute('data-et-toc-side') || 'left';
                clearResizeSession();
                activeDragAnchor = captureReadingAnchor() || lastReadingAnchor;

                var prevUserSelect = '';
                var prevCursor = '';
                var finished = false;
                try {
                    if (document.body) {
                        prevUserSelect = document.body.style.userSelect || '';
                        document.body.style.userSelect = 'none';
                    }
                    prevCursor = document.documentElement.style.cursor || '';
                    document.documentElement.style.cursor = 'ew-resize';
                    if (isPointer && pointerId !== null && resizer.setPointerCapture) {
                        resizer.setPointerCapture(pointerId);
                    }
                } catch (eStyle) {
                    // ignore
                }

                function onMove(ev) {
                    if (finished) return;
                    if (isPointer && pointerId !== null && typeof ev.pointerId === 'number' && ev.pointerId !== pointerId) {
                        return;
                    }
                    var dx = ev.clientX - startX;
                    var next = startWidth + (side === 'right' ? -dx : dx);

                    var maxW = Math.floor(window.innerWidth * 0.75);
                    if (!maxW || maxW < MIN_WIDTH) maxW = MIN_WIDTH;
                    next = clamp(next, MIN_WIDTH, maxW);

                    setSidebarWidthPx(next);
                    applyBodyOffset();
                    if (activeDragAnchor) restoreReadingAnchor(activeDragAnchor);
                }

                function onUp(ev) {
                    if (finished) return;
                    if (ev && isPointer && pointerId !== null && typeof ev.pointerId === 'number' && ev.pointerId !== pointerId) {
                        return;
                    }
                    finished = true;

                    try {
                        if (isPointer) {
                            window.removeEventListener('pointermove', onMove);
                            window.removeEventListener('pointerup', onUp);
                            window.removeEventListener('pointercancel', onUp);
                            resizer.removeEventListener('lostpointercapture', onUp);
                            if (pointerId !== null && resizer.releasePointerCapture) {
                                resizer.releasePointerCapture(pointerId);
                            }
                        } else {
                            window.removeEventListener('mousemove', onMove);
                            window.removeEventListener('mouseup', onUp);
                        }
                        window.removeEventListener('blur', onUp);
                    } catch (eOff) {
                        // ignore
                    }
                    try {
                        if (document.body) document.body.style.userSelect = prevUserSelect;
                        document.documentElement.style.cursor = prevCursor;
                    } catch (eRestore) {
                        // ignore
                    }

                    var dragAnchor = activeDragAnchor;
                    activeDragAnchor = null;

                    if (dragAnchor) {
                        if (!dragAnchor.isScrollFallback) lastReadingAnchor = dragAnchor;
                        restoreReadingAnchor(dragAnchor);
                    } else {
                        scheduleDelayedBaselineAnchorCapture(0);
                    }

                    // Resizing can cause reflow (line wrap) so rebuild index once after drag.
                    markTocDirty();
                    scheduleActiveUpdate();

                    // Persist width after the user finishes dragging.
                    safeSet(KEY_TOC_WIDTH, getSidebarWidthPx());
                }

                try {
                    e.preventDefault();
                    if (isPointer) {
                        window.addEventListener('pointermove', onMove);
                        window.addEventListener('pointerup', onUp);
                        window.addEventListener('pointercancel', onUp);
                        resizer.addEventListener('lostpointercapture', onUp);
                    } else {
                        window.addEventListener('mousemove', onMove);
                        window.addEventListener('mouseup', onUp);
                    }
                    window.addEventListener('blur', onUp);
                } catch (eBind) {
                    // ignore
                }
            };

            if (window.PointerEvent) {
                resizer.addEventListener('pointerdown', function (e) {
                    startResizeDrag(e, true);
                });
            } else {
                resizer.addEventListener('mousedown', function (e) {
                    startResizeDrag(e, false);
                });
            }
        }

        function ensureSidebarToc() {
            if (!sidebarBody) return;
            if (sidebarBody.getAttribute('data-et-built') === '1') return;
            sidebarBody.setAttribute('data-et-built', '1');

            sidebarHrefMap = Object.create(null);
            activeSidebarLink = null;

            var top = document.getElementById(TOP_ID);
            var sourceList = top ? top.querySelector('ul') : null;
            if (!sourceList) {
                var first = document.querySelector('a[id^="toc_"]');
                if (first && first.closest) sourceList = first.closest('ul');
            }
            if (!sourceList) return;

            var clone = sourceList.cloneNode(true);

            // Remove IDs from the cloned TOC to keep IDs unique, and add hover tooltips.
            var links = clone.querySelectorAll('a');
            for (var i = 0; i < links.length; i++) {
                var a = links[i];
                var id = a.getAttribute('id');
                if (id && id.indexOf('toc_') === 0) {
                    a.removeAttribute('id');
                }
                var txt = normalizeText(a.textContent);
                if (txt) a.setAttribute('title', txt);

                var href = a.getAttribute('href') || '';
                if (href) sidebarHrefMap[href] = a;
            }

            // Strip inline styles on the cloned tree to avoid odd layout in the sidebar.
            try {
                clone.removeAttribute('style');
                var uls = clone.querySelectorAll('ul');
                for (var j = 0; j < uls.length; j++) {
                    uls[j].removeAttribute('style');
                }
            } catch (e2) {
                // ignore
            }

            sidebarBody.appendChild(clone);
        }

        function clearActive() {
            if (activeSidebarLink) {
                try {
                    activeSidebarLink.classList.remove('et-toc-active');
                } catch (eR) {
                    // ignore
                }
            }
            activeSidebarLink = null;
        }

        function findSidebarLinkByHref(href) {
            if (!sidebarBody || !href) return null;
            if (sidebarHrefMap && sidebarHrefMap[href]) return sidebarHrefMap[href];
            var links = sidebarBody.querySelectorAll('a[href]');
            for (var i = 0; i < links.length; i++) {
                if (links[i].getAttribute('href') === href) return links[i];
            }
            return null;
        }

        function isCollapsed() {
            try {
                return sidebar.getAttribute('data-et-toc-state') === 'collapsed';
            } catch (eC) {
                return false;
            }
        }

        function focusByHref(href) {
            ensureSidebarToc();
            if (!href) return;

            var link = findSidebarLinkByHref(href);
            if (!link) return;

            if (activeSidebarLink && activeSidebarLink !== link) {
                try { activeSidebarLink.classList.remove('et-toc-active'); } catch (eA0) { /* ignore */ }
            }

            try { link.classList.add('et-toc-active'); } catch (eA1) { /* ignore */ }
            activeSidebarLink = link;

            if (isCollapsed()) return;
            try {
                link.scrollIntoView({ block: 'nearest' });
            } catch (e) {
                // ignore
            }
        }

        function focusByTocId(tocId) {
            if (!tocId) return;

            // Always track the latest active TOC id even when collapsed.
            activeTocId = tocId;

            var href = null;
            try {
                if (tocIdToHref && tocIdToHref[tocId]) href = tocIdToHref[tocId];
            } catch (eH0) {
                href = null;
            }

            if (!href) {
                var topLink = document.getElementById(tocId);
                href = topLink ? (topLink.getAttribute('href') || null) : null;
            }

            if (!href) return;
            if (isCollapsed()) return;
            focusByHref(href);
        }

        function updateActiveFromScroll() {
            if (isCollapsed()) return;
            ensureTocIndex();
            if (!tocIndex || !tocIndex.length) return;

            // Pick the last TOC target whose top is above the viewport top (with a small offset).
            var y = (window.scrollY || 0) + 24;
            var lo = 0;
            var hi = tocIndex.length - 1;
            var idx = 0;
            while (lo <= hi) {
                var mid = (lo + hi) >> 1;
                if (tocIndex[mid].top <= y) {
                    idx = mid;
                    lo = mid + 1;
                } else {
                    hi = mid - 1;
                }
            }

            var tocId = tocIndex[idx].tocId;
            if (!tocId || tocId === activeTocId) return;
            activeTocId = tocId;
            focusByHref(tocIndex[idx].href);
        }

        // Button wiring
        if (collapseBtn) {
            collapseBtn.addEventListener('click', function () {
                var collapsed = sidebar.getAttribute('data-et-toc-state') === 'collapsed';
                var overlayMode = isOverlayMode();
                var anchor = null;

                if (overlayMode) {
                    if (collapsed) {
                        anchor = captureReadingAnchor() || lastReadingAnchor;
                        startOverlaySession(anchor || buildScrollFallbackAnchor(0));
                    } else {
                        anchor = (!overlaySessionDirty && overlaySessionAnchor)
                            ? overlaySessionAnchor
                            : (captureVisibleHashTargetAnchor() || captureReadingAnchor() || lastReadingAnchor);
                    }
                }

                runWithPreservedReadingPosition(function () {
                    setCollapsed(!collapsed);
                    safeSet(KEY_TOC_STATE, sidebar.getAttribute('data-et-toc-state') || (!collapsed ? 'collapsed' : 'expanded'));
                }, anchor);

                if (overlayMode && !collapsed) {
                    clearOverlaySession();
                }
            });
        }
        if (sideBtn) {
            sideBtn.addEventListener('click', function () {
                var side = sidebar.getAttribute('data-et-toc-side') || 'left';
                if (isOverlayMode() && !isCollapsed()) markOverlaySessionDirty();
                runWithPreservedReadingPosition(function () {
                    setSide(side === 'right' ? 'left' : 'right');
                    safeSet(KEY_TOC_SIDE, sidebar.getAttribute('data-et-toc-side') || (side === 'right' ? 'left' : 'right'));
                });
            });
        }
        if (highlightBtn) {
            highlightBtn.addEventListener('click', function () {
                var enabled = highlightBtn.getAttribute('data-et-highlight-enabled') !== 'false';
                enabled = !enabled;
                highlightBtn.setAttribute('data-et-highlight-enabled', enabled ? 'true' : 'false');
                setHighlightButtonLabel();
                // Set global flag for highlight functionality
                window.etHighlightEnabled = enabled;
                safeSet(KEY_PAIR_HIGHLIGHT, enabled ? 'true' : 'false');
            });
        }

        // Note: do NOT intercept clicks of `#toc_...` anchors.
        // `↩` uses `href="#toc_xxx"` to jump back to the top TOC. We keep that default behavior.

        function onHash() {
            var h = (location.hash || '');
            if (h.indexOf('#toc_') === 0) {
                // Sync sidebar highlight without changing layout (avoid reflow that may interfere with anchor jumps).
                focusByTocId(h.slice(1));
            }
            if (!isRestoringViewport && isOverlayMode() && !isCollapsed()) markOverlaySessionDirty();
            cancelRestoreGuard();
            clearResizeSession();
            lastReadingAnchor = null;
            viewportW0 = getViewportWidth();
            viewportH0 = getViewportHeight();
            contentW0 = getContentViewportWidth();
            readerW0 = getReaderWidth();
            dpr0 = getDevicePixelRatio();
            lastOverlayMode = isOverlayMode();
            scheduleDelayedBaselineAnchorCapture(60);
        }
        window.addEventListener('hashchange', onHash);

        function addWindowListener(name, handler) {
            try {
                window.addEventListener(name, handler, { passive: true });
            } catch (e3) {
                window.addEventListener(name, handler);
            }
        }

        function isEventInUiControl(e) {
            var target = e && e.target;
            if (!target) return false;
            var el = (target.nodeType === 1) ? target : target.parentElement;
            try {
                if (el && sidebar && sidebar.contains(el)) return true;
                var settingsPanel = document.getElementById(SETTINGS_PANEL_ID);
                if (el && settingsPanel && settingsPanel.contains(el)) return true;
            } catch (eUI) {
                // ignore
            }
            return false;
        }

        function onUserScrollIntent() {
            if (isRestoringViewport) cancelRestoreGuard();
            clearResizeSession();
        }

        // User-initiated scroll intents always take precedence over pending programmatic restores.
        addWindowListener('wheel', function (e) {
            // Ignore Ctrl/Cmd+wheel (browser zoom / trackpad pinch-zoom) and scrolling inside UI panels.
            if (e && (e.ctrlKey || e.metaKey)) return;
            if (isEventInUiControl(e)) return;
            onUserScrollIntent();
        });

        var touchScrollStart = null; // { id, x, y }

        addWindowListener('touchstart', function (e) {
            // Only track single-finger touches outside UI panels; wait for actual movement
            // in `touchmove` so taps (e.g. highlight clicks) or thumb touches while rotating
            // the phone do not prematurely cancel an active resize/restore session.
            if (!e || !e.touches || e.touches.length !== 1 || isEventInUiControl(e)) {
                touchScrollStart = null;
                return;
            }
            var t = e.touches[0];
            touchScrollStart = {
                id: typeof t.identifier === 'number' ? t.identifier : null,
                x: t.clientX,
                y: t.clientY
            };
        });

        addWindowListener('touchmove', function (e) {
            if (!touchScrollStart || !e || !e.touches) return;
            if (e.touches.length !== 1) {
                touchScrollStart = null;
                return;
            }
            var t = e.touches[0];
            if (touchScrollStart.id !== null && typeof t.identifier === 'number' && t.identifier !== touchScrollStart.id) {
                touchScrollStart = null;
                return;
            }
            var dx = Math.abs(t.clientX - touchScrollStart.x);
            var dy = Math.abs(t.clientY - touchScrollStart.y);
            if (dy >= 6 || dx >= 6) {
                touchScrollStart = null;
                onUserScrollIntent();
            }
        });

        addWindowListener('touchend', function () {
            touchScrollStart = null;
        });

        addWindowListener('touchcancel', function () {
            touchScrollStart = null;
        });

        addWindowListener('keydown', function (e) {
            if (!e || e.altKey) return;
            if (isEventInUiControl(e)) return;
            var target = e.target;
            if (target && target.nodeType === 1) {
                var tag = target.tagName;
                if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable) return;
            }
            var key = e.key || '';
            var isHomeEnd = (key === 'Home' || key === 'End');
            var isScrollKey = isHomeEnd ||
                (!e.ctrlKey && !e.metaKey && (
                    key === 'ArrowUp' || key === 'ArrowDown' ||
                    key === 'PageUp' || key === 'PageDown' ||
                    key === ' ' || key === 'Spacebar'
                ));
            if (isScrollKey) onUserScrollIntent();
        });

        // Keep the active TOC item in sync with reading position.
        addWindowListener('scroll', function () {
            if (isRestoringViewport) {
                if (lastRestoredScrollY !== null && Math.abs(getScrollY() - lastRestoredScrollY) <= 4) {
                    scheduleActiveUpdate();
                    return;
                }
                // Scroll moved significantly away from our programmatic restore (e.g. user scroll
                // or browser find-in-page): stop guarding and accept the new reading position.
                cancelRestoreGuard();
            }
            // Any non-restored scroll supersedes an active resize session (including during the
            // settle window after the restore guard has already expired).
            clearResizeSession();
            if (isOverlayMode() && !isCollapsed()) markOverlaySessionDirty();
            scheduleActiveUpdate();
            scheduleBaselineAnchorCapture();
        });

        addWindowListener('resize', function () {
            var w = getViewportWidth();
            var h = getViewportHeight();
            var cw = getContentViewportWidth();
            var dpr = getDevicePixelRatio();
            var nowOverlay = isOverlayMode();

            var prevReaderW = readerW0;
            var viewportWidthChanged = Math.abs(w - viewportW0) >= 2 || Math.abs(cw - contentW0) >= 2;
            var heightChanged = Math.abs(h - viewportH0) >= 2;
            var dprChanged = Math.abs(dpr - dpr0) > 0.001;
            var overlayChanged = nowOverlay !== lastOverlayMode;

            viewportW0 = w;
            viewportH0 = h;
            contentW0 = cw;
            dpr0 = dpr;
            lastOverlayMode = nowOverlay;

            if (!isRestoringViewport && nowOverlay && !isCollapsed()) markOverlaySessionDirty();

            // Pure height changes (Firefox find bar open/close, browser UI, mobile address bar)
            // normally do not alter text wrapping or sidebar overlay mode. Only compensate on
            // non-mobile/coarse-pointer viewports when the user did not scroll AND the anchored
            // text actually shifted (>4px, e.g. from a `vh`-sized cover/figure above).
            if (!viewportWidthChanged && !overlayChanged && !dprChanged) {
                readerW0 = getReaderWidth();
                scheduleActiveUpdate();

                var isCoarseTouch = nowOverlay;
                if (!isCoarseTouch) {
                    try {
                        if (window.matchMedia && (
                            window.matchMedia('(pointer: coarse)').matches ||
                            window.matchMedia('(hover: none)').matches
                        )) {
                            isCoarseTouch = true;
                        }
                    } catch (eCT) {
                        // ignore
                    }
                }

                if (heightChanged && !isCoarseTouch) {
                    if (resizeSessionAnchor) {
                        restoreReadingAnchor(resizeSessionAnchor);
                        scheduleResizeSettle();
                        return;
                    }
                    if (lastReadingAnchor && !lastReadingAnchor.isScrollFallback && isFinite(lastReadingAnchor.scrollY)) {
                        if (Math.abs(getScrollY() - lastReadingAnchor.scrollY) <= 2) {
                            var vPos = getAnchorPosition(lastReadingAnchor);
                            if (vPos && isFinite(vPos.top) && isFinite(vPos.targetY) && Math.abs(vPos.top - vPos.targetY) > 4) {
                                resizeSessionAnchor = lastReadingAnchor;
                                markTocDirty();
                                restoreReadingAnchor(resizeSessionAnchor);
                                scheduleResizeSettle();
                                return;
                            }
                        }
                    }
                }

                if (!resizeSessionAnchor && !isBaselineAnchorFresh(lastReadingAnchor, false)) {
                    scheduleBaselineAnchorCapture();
                }
                return;
            }

            basePaddingDirty = true;
            markTocDirty();

            if (!resizeSessionAnchor) {
                // By the time `resize` fires, layout has already reflowed to the new width.
                // Prefer the pre-resize baseline anchor when it is still fresh for the current
                // scroll position (or across browser zoom); fall back to live capture if stale.
                resizeSessionAnchor = isBaselineAnchorFresh(lastReadingAnchor, dprChanged)
                    ? lastReadingAnchor
                    : captureReadingAnchor();
                if (resizeSessionAnchor && !resizeSessionAnchor.isScrollFallback) {
                    lastReadingAnchor = resizeSessionAnchor;
                }
            }

            applyBodyOffset();
            var rwAfter = getReaderWidth();
            readerW0 = rwAfter;

            var layoutWidthChanged = dprChanged || overlayChanged ||
                !(prevReaderW > 0 && rwAfter > 0 && Math.abs(rwAfter - prevReaderW) < 1);

            if (layoutWidthChanged && resizeSessionAnchor) {
                // Restore synchronously in the resize frame to avoid a 1-frame jump.
                restoreReadingAnchor(resizeSessionAnchor);
                scheduleResizeSettle();
            } else if (!layoutWidthChanged) {
                // Reader column width was unaffected (e.g. window resized outside max-width).
                clearResizeSession();
            }
            scheduleActiveUpdate();
        });
        addWindowListener('load', function () {
            basePaddingDirty = true;
            markTocDirty();
            applyBodyOffset();
            viewportW0 = getViewportWidth();
            viewportH0 = getViewportHeight();
            contentW0 = getContentViewportWidth();
            readerW0 = getReaderWidth();
            dpr0 = getDevicePixelRatio();
            scheduleActiveUpdate();
            if (!resizeSessionAnchor) {
                scheduleDelayedBaselineAnchorCapture(0);
            }
        });

        // Init
        try {
            // Defensively disable native scroll anchoring even on older HTMLs without updated CSS.
            if (document.documentElement && !document.documentElement.style.overflowAnchor) {
                document.documentElement.style.overflowAnchor = 'none';
            }
        } catch (eOAInit) {
            // ignore
        }

        viewportW0 = getViewportWidth();
        viewportH0 = getViewportHeight();
        contentW0 = getContentViewportWidth();
        readerW0 = getReaderWidth();
        dpr0 = getDevicePixelRatio();
        lastOverlayMode = isOverlayMode();

        if (savedWidth != null && isFinite(savedWidth)) {
            var maxW0 = Math.floor((window.innerWidth || 0) * 0.75);
            if (!maxW0 || maxW0 < MIN_WIDTH) maxW0 = MIN_WIDTH;
            var w0 = clamp(savedWidth, MIN_WIDTH, maxW0);
            setSidebarWidthPx(w0);
        }

        setSide(savedSide || sidebar.getAttribute('data-et-toc-side') || 'left');

        var initialState = savedState || sidebar.getAttribute('data-et-toc-state') || 'expanded';
        var initialCollapsed = (initialState === 'collapsed');
        if (!savedState && !initialCollapsed && isOverlayMode()) initialCollapsed = true;
        setCollapsed(initialCollapsed);

        if (highlightBtn) {
            var initialEnabled = (savedHighlight !== null) ? savedHighlight : false;
            window.etHighlightEnabled = initialEnabled;
            highlightBtn.setAttribute('data-et-highlight-enabled', initialEnabled ? 'true' : 'false');
            setHighlightButtonLabel();
        }

        if (!isCollapsed()) ensureSidebarToc();
        onHash();
        // Initial highlight.
        scheduleActiveUpdate();
        scheduleDelayedBaselineAnchorCapture(0);

        try {
            sidebar.setAttribute('data-et-toc-ready', '1');
        } catch (eReady) {
            // ignore
        }
    });
})();
