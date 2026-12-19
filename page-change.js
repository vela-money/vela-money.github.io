// Vela's website: the page change. The button you press shrinks into a round spinner, a violet circle grows over the
// screen with Vela's sail, and the next page opens out of it. Used by every website page (loaded in <head>).
// Only transforms, opacity and clip-path are animated, so it stays smooth.
(function () {
    var root = document.documentElement;
    var KEY = 'vela-cover';
    if (!window.matchMedia || matchMedia('(prefers-reduced-motion: reduce)').matches || !Element.prototype.animate) return;
    var css = document.createElement('style');
    css.textContent = '.pc{position:fixed;inset:0;z-index:200;overflow:hidden;contain:strict}'
        + '.pc-dot{position:absolute;border-radius:50%;background:radial-gradient(circle,#6d28d9,#4c1d95);will-change:transform;transform:scale(0)}'
        + '.pc-btn{position:absolute;display:grid;place-items:center;will-change:clip-path}'
        + '.pc-btn::after{content:"";width:20px;height:20px;box-sizing:border-box;border-radius:50%;border:2.5px solid #fff;border-right-color:transparent;animation:pcSpin .7s linear infinite}'
        + '.pc-in{position:absolute;inset:0;display:grid;place-content:center;justify-items:center;gap:14px;color:#fff;font:600 1rem Figtree,system-ui,sans-serif;opacity:0}'
        + '.pc-in svg{width:64px;height:64px}'
        + '.pc-in b{width:120px;height:3px;border-radius:3px;background:rgba(255,255,255,.25);overflow:hidden}'
        + '.pc-in b i{display:block;height:100%;background:#fff;transform-origin:0 50%;transform:scaleX(0)}'
        + '.pc-full{background:radial-gradient(circle,#6d28d9,#4c1d95)}'
        + '@keyframes pcSpin{to{transform:rotate(360deg)}}'
        + '@keyframes pcOpen{from{clip-path:circle(75vmax at 50% 50%)}to{clip-path:circle(0 at 50% 50%)}}'
        // The menu is part of the picture here (not held in place), so it can't show through the violet.
        + 'html.pc-on .nav,html.pc-open .nav{view-transition-name:none!important}'
        + 'html.pc-open::view-transition-old(root){animation:pcOpen .65s cubic-bezier(.65,0,.2,1) both;mix-blend-mode:normal;z-index:2}'
        + 'html.pc-open::view-transition-new(root){animation:none;mix-blend-mode:normal;z-index:1}';
    document.head.appendChild(css);

    /* ---------- Arriving: the violet opens and the page is there ---------- */
    var covered = false;
    try { covered = Date.now() - Number(sessionStorage.getItem(KEY) || 0) < 15000; sessionStorage.removeItem(KEY); } catch (e) { /* storage blocked */ }
    var openOver = function () { // browsers that can't animate between two pages
        var c = document.createElement('div');
        c.className = 'pc pc-full';
        c.style.pointerEvents = 'none';
        root.appendChild(c);
        c.animate([{ clipPath: 'circle(75vmax at 50% 50%)' }, { clipPath: 'circle(0 at 50% 50%)' }], { duration: 650, easing: 'cubic-bezier(.65, 0, .2, 1)', fill: 'forwards' }).onfinish = function () { c.remove(); };
    };
    if (covered && 'onpagereveal' in window) {
        addEventListener('pagereveal', function (e) {
            if (!covered) return;
            covered = false;
            if (!e.viewTransition) { openOver(); return; }
            root.classList.add('pc-open');
            var done = function () { root.classList.remove('pc-open'); };
            e.viewTransition.finished.then(done, done);
        });
    } else if (covered) openOver();

    /* ---------- Leaving ---------- */
    var SAIL = '<svg viewBox="0 0 24 24"><path d="M8.5 6 L8.5 18 L4 17 Z" fill="rgba(255,255,255,0.35)" stroke="#fff" stroke-width="1.5" stroke-linejoin="round"/><line x1="9.5" y1="4" x2="9.5" y2="20" stroke="#fff" stroke-width="1.8" stroke-linecap="round"/><path d="M10.5 5 Q17 11 19 16 L10.5 19 Z" fill="#ff2a5f" stroke="#ff2a5f" stroke-width="1.5" stroke-linejoin="round"/></svg>';
    var cover = null, hidden = null, timers = [], toApp = false;
    var undo = function () {
        timers.forEach(clearTimeout); timers = [];
        if (cover) cover.remove();
        if (hidden) hidden.style.visibility = '';
        cover = hidden = null;
        root.classList.remove('pc-on');
    };
    var after = function (ms, fn) { timers.push(setTimeout(fn, ms)); };
    var leave = function (a, e, text, go) {
        var W = innerWidth, H = innerHeight, r = a.getBoundingClientRect();
        var isBtn = a.matches('.btn, .opt, .way, .btn-app');
        var h = isBtn ? Math.min(r.height, 60) : 20;
        var cx = isBtn ? r.left + r.width / 2 : e.clientX || r.left + r.width / 2, cy = isBtn ? r.top + r.height / 2 : e.clientY || r.top + r.height / 2;
        cover = document.createElement('div');
        cover.className = 'pc';
        cover.setAttribute('aria-hidden', 'true');
        cover.innerHTML = '<div class="pc-dot"></div><div class="pc-in">' + SAIL + '<span></span><b><i></i></b></div>';
        cover.querySelector('span').textContent = text;
        var dot = cover.firstChild, inner = cover.lastChild;
        var R = Math.ceil(Math.hypot(Math.max(cx, W - cx), Math.max(cy, H - cy))) + 4;
        dot.style.cssText = 'left:' + (cx - R) + 'px;top:' + (cy - R) + 'px;width:' + 2 * R + 'px;height:' + 2 * R + 'px';
        root.classList.add('pc-on');
        document.body.appendChild(cover);
        var start = 0;
        if (isBtn) {
            start = 430;
            var m = document.createElement('div'), side = Math.max(0, (r.width - h) / 2), top = Math.max(0, (r.height - h) / 2);
            m.className = 'pc-btn';
            m.style.cssText = 'left:' + r.left + 'px;top:' + r.top + 'px;width:' + r.width + 'px;height:' + r.height + 'px;background:' + (a.classList.contains('btn-main') ? getComputedStyle(a).backgroundColor : '#6d28d9');
            cover.insertBefore(m, dot);
            m.animate([{ clipPath: 'inset(0 0 round ' + Math.min(r.height / 2, parseFloat(getComputedStyle(a).borderTopLeftRadius) || 0) + 'px)' }, { clipPath: 'inset(' + top + 'px ' + side + 'px round ' + h / 2 + 'px)' }], { duration: 280, easing: 'cubic-bezier(.65, 0, .35, 1)', fill: 'forwards' });
            hidden = a;
            a.style.visibility = 'hidden';
        }
        dot.animate([{ transform: 'scale(' + (isBtn ? h / 2 / R : 0) + ')' }, { transform: 'scale(1)' }], { duration: 560, delay: start, easing: 'cubic-bezier(.6, 0, .2, 1)', fill: 'forwards' });
        inner.animate([{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }], { duration: 320, delay: start + 280, easing: 'cubic-bezier(.22, 1, .36, 1)', fill: 'forwards' });
        cover.querySelector('b i').animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: 620, delay: start + 320, easing: 'cubic-bezier(.3, 0, .2, 1)', fill: 'forwards' });
        after(start + 900, go);
        after(start + 12000, undo); // the page didn't open (stopped, no connection): give this one back
    };
    var label = function (path) {
        return /contact/.test(path) ? 'Opening Contact' : /privacy/.test(path) ? 'Opening the privacy policy' : /features/.test(path) ? 'Opening features'
            : /pricing/.test(path) ? 'Opening pricing' : /about/.test(path) ? 'Opening About Vela' : /terms|refund/.test(path) ? 'Opening the policy' : 'Opening Vela';
    };
    document.addEventListener('pointerdown', function (e) {
        var b = e.target.closest && e.target.closest('.btn, .opt, .way, .btn-app');
        if (b) b.animate([{ scale: 1 }, { scale: 0.96 }, { scale: 1 }], { duration: 260, easing: 'ease-out' });
    }, { passive: true });
    document.addEventListener('click', function (e) {
        var a = e.target.closest && e.target.closest('a[href]');
        if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.target === '_blank' || a.hasAttribute('download')) return;
        var url = new URL(a.href, location.href);
        if (url.origin !== location.origin || (url.pathname === location.pathname && (url.hash || url.search === location.search))) return;
        e.preventDefault();
        if (cover) return;
        var href = url.href, app = /^\/app\/(index\.html)?$/.test(url.pathname);
        // On an Android phone with Vela installed, open the app itself; without it, Android opens Vela on the web instead
        if (app && /Android/i.test(navigator.userAgent)) {
            href = 'intent://open#Intent;scheme=io.github.dinsara0611.vela;package=io.github.dinsara0611.vela;S.browser_fallback_url=' + encodeURIComponent(href) + ';end';
            toApp = true;
        }
        if (!app) { // fetched while the animation plays, so the next page is ready when it ends
            var l = document.createElement('link'); l.rel = 'prefetch'; l.href = url.href; document.head.appendChild(l);
        }
        leave(a, e, label(url.pathname), function () {
            if (!app) try { sessionStorage.setItem(KEY, String(Date.now())); } catch (err) { /* storage blocked */ }
            location.href = href;
        });
    });
    // Back to this page (the Back button, or from the Vela app): take the violet away
    addEventListener('pageshow', function (e) { if (e.persisted) undo(); });
    document.addEventListener('visibilitychange', function () { if (toApp && document.visibilityState === 'visible') { toApp = false; undo(); } });
})();
