// Which country the visitor is in, so the Premium price shows in the right money (Sri Lanka: rupees; elsewhere: US dollars).
// Vercel adds the country from the visitor's internet address (a VPN counts as its country). Nothing is stored.
// Open to any page (the Android app asks too), and never cached, so a different network gives a fresh answer.
module.exports = (req, res) => {
    const c = String(req.headers['x-vercel-ip-country'] || '').toUpperCase();
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ country: /^[A-Z]{2}$/.test(c) ? c : null }));
};
