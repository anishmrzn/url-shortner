const express = require('express');
const crypto = require('crypto');
const db = require('./database');
const rateLimiter = require('./rateLimiter');

const router = express.Router();

function generateAlias() {
    return crypto.randomBytes(4).toString('base64').replace(/[^a-zA-Z0-9]/g, '').substring(0, 6);
}

router.post('/api/shorten', rateLimiter, (req, res) => {
    const { url } = req.body;
    if (!url) {
        return res.status(400).json({ error: 'URL is required' });
    }

    let alias = generateAlias();

    const insertUrl = (retryCount) => {
        db.run(`INSERT INTO urls (original_url, alias) VALUES (?, ?)`, [url, alias], function (err) {
            if (err) {
                if (err.message.includes('UNIQUE constraint failed') && retryCount < 5) {
                    alias = generateAlias();
                    return insertUrl(retryCount + 1);
                }
                return res.status(500).json({ error: 'Database error' });
            }
            res.status(201).json({
                alias: alias,
                short_url: `${req.protocol}://${req.get('host')}/${alias}`
            });
        });
    };

    insertUrl(0);
});

router.get('/api/analytics', (req, res) => {
    const urlsQuery = `SELECT id, original_url, alias FROM urls`;

    db.all(urlsQuery, [], (err, urls) => {
        if (err) {
            return res.status(500).json({ error: 'Database error fetching URLs' });
        }

        const now = new Date();
        const past7Days = new Date(now.getTime() - (7 * 24 * 60 * 60 * 1000));

        const clicksQuery = `
            SELECT url_id, 
                   date(created_at) as click_date, 
                   COUNT(*) as click_count 
            FROM clicks 
            WHERE created_at >= ?
            GROUP BY url_id, click_date
        `;

        db.all(clicksQuery, [past7Days.toISOString()], (err, clicksData) => {
            if (err) {
                return res.status(500).json({ error: 'Database error fetching clicks' });
            }

            const analytics = urls.map(u => {
                const urlClicks = clicksData.filter(c => c.url_id === u.id);

                const clicks_last_7_days = [];
                for (let i = 6; i >= 0; i--) {
                    const d = new Date(now.getTime() - (i * 24 * 60 * 60 * 1000));
                    const dateStr = d.toISOString().split('T')[0];
                    const clickForDate = urlClicks.find(c => c.click_date === dateStr);
                    clicks_last_7_days.push(clickForDate ? clickForDate.click_count : 0);
                }

                const totalClicksArr = Object.values(clicks_last_7_days);
                const total_clicks = totalClicksArr.reduce((a, b) => a + b, 0);

                return {
                    alias: u.alias,
                    original_url: u.original_url,
                    total_clicks: total_clicks,
                    clicks_last_7_days: clicks_last_7_days
                };
            });

            res.status(200).json(analytics);
        });
    });
});

router.get('/:alias', (req, res) => {
    const alias = req.params.alias;

    db.get(`SELECT id, original_url FROM urls WHERE alias = ?`, [alias], (err, row) => {
        if (err || !row) {
            return res.status(404).send('URL not found');
        }

        const ip = req.ip || req.connection.remoteAddress;

        db.run(`INSERT INTO clicks (url_id, ip_address) VALUES (?, ?)`, [row.id, ip], (err) => {
            if (err) console.error('Error logging click:', err.message);
        });

        res.redirect(row.original_url);
    });
});

module.exports = router;
