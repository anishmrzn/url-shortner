const API_BASE = 'http://localhost:5000/api';
let urlChart = null;
let allAnalyticsData = [];
let countdownInterval = null;
const form = document.getElementById('shorten-form');
const longUrlInput = document.getElementById('long-url');
const submitBtn = document.getElementById('shorten-btn');
const resultContainer = document.getElementById('result-container');
const shortUrlLink = document.getElementById('short-url-link');
const copyBtn = document.getElementById('copy-btn');
const errorContainer = document.getElementById('error-container');
const errorMessage = document.getElementById('error-message');
const countdownContainer = document.getElementById('countdown-container');
const countdownTimer = document.getElementById('countdown-timer');
const urlList = document.getElementById('url-list');
const refreshBtn = document.getElementById('refresh-btn');
const chartTitle = document.getElementById('chart-title');
const chartCanvas = document.getElementById('clicksChart');
Chart.defaults.color = '#94a3b8';
Chart.defaults.font.family = 'Inter';
form.addEventListener('submit', handleShortenSubmit);
copyBtn.addEventListener('click', copyToClipboard);
refreshBtn.addEventListener('click', loadAnalytics);
document.addEventListener('DOMContentLoaded', () => {
    loadAnalytics();
});
async function handleShortenSubmit(e) {
    e.preventDefault();
    const url = longUrlInput.value.trim();
    if (!url) return;
    hideErrors();
    resultContainer.classList.add('hidden');
    setLoadingState(true);

    try {
        const response = await fetch(`${API_BASE}/shorten`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ url })
        });

        const data = await response.json();

        if (response.ok) {
            longUrlInput.value = '';
            showResult(data.short_url);
            loadAnalyticsSilent();
        } else if (response.status === 429) {
            handleRateLimit(data);
        } else {
            showError(data.error || 'Something went wrong');
        }
    } catch (err) {
        showError('Network error. Is the backend running?');
        console.error(err);
    } finally {
        setLoadingState(false);
    }
}

function showResult(shortUrl) {
    shortUrlLink.href = shortUrl;
    shortUrlLink.textContent = shortUrl;
    resultContainer.classList.remove('hidden');
    copyBtn.textContent = 'Copy';
    copyBtn.style.background = 'var(--success)';
}

function handleRateLimit(data) {
    showError(data.error || 'Rate limit exceeded');

    if (data.retry_after_seconds) {
        let seconds = data.retry_after_seconds;
        countdownTimer.textContent = seconds;
        countdownContainer.classList.remove('hidden');
        submitBtn.disabled = true;

        clearInterval(countdownInterval);
        countdownInterval = setInterval(() => {
            seconds--;
            countdownTimer.textContent = seconds;

            if (seconds <= 0) {
                clearInterval(countdownInterval);
                hideErrors();
                submitBtn.disabled = false;
            }
        }, 1000);
    }
}

function showError(msg) {
    errorMessage.textContent = msg;
    errorContainer.classList.remove('hidden');
}

function hideErrors() {
    errorContainer.classList.add('hidden');
    countdownContainer.classList.add('hidden');
    clearInterval(countdownInterval);
}

function setLoadingState(isLoading) {
    submitBtn.disabled = isLoading;
    submitBtn.textContent = isLoading ? '...' : 'Shorten';
}

function copyToClipboard() {
    navigator.clipboard.writeText(shortUrlLink.href).then(() => {
        copyBtn.textContent = 'Copied!';
        copyBtn.style.background = 'var(--accent)';
    });
}

async function loadAnalytics() {
    refreshBtn.disabled = true;
    refreshBtn.textContent = 'Refreshing...';
    try {
        const response = await fetch(`${API_BASE}/analytics`);
        if (response.ok) {
            const data = await response.json();
            allAnalyticsData = data;
            renderUrlList(data);
        }
    } catch (err) {
        console.error('Failed to load analytics', err);
        urlList.innerHTML = `<li class="error-alert">Failed to load data</li>`;
    } finally {
        refreshBtn.disabled = false;
        refreshBtn.textContent = 'Refresh Data';
    }
}

async function loadAnalyticsSilent() {
    try {
        const response = await fetch(`${API_BASE}/analytics`);
        if (response.ok) {
            allAnalyticsData = await response.json();
            renderUrlList(allAnalyticsData, true);
        }
    } catch (err) { }
}

function renderUrlList(data, keepSelection = false) {
    urlList.innerHTML = '';

    if (data.length === 0) {
        urlList.innerHTML = '<li style="color:var(--text-secondary)">No URLs shortened yet.</li>';
        return;
    }
    const sortedData = [...data].sort((a, b) => b.total_clicks - a.total_clicks);

    let activeAlias = null;
    if (keepSelection) {
        const activeEl = document.querySelector('.url-item.active');
        if (activeEl) activeAlias = activeEl.dataset.alias;
    } else if (sortedData.length > 0) {
        activeAlias = sortedData[0].alias;
    }

    sortedData.forEach(item => {
        const li = document.createElement('li');
        li.className = `url-item ${item.alias === activeAlias ? 'active' : ''}`;
        li.dataset.alias = item.alias;

        li.innerHTML = `
            <div class="url-alias">
                /${item.alias}
                <span class="click-badge">${item.total_clicks}</span>
            </div>
            <div class="url-original" title="${item.original_url}">
                ${item.original_url}
            </div>
        `;

        li.addEventListener('click', () => {
            document.querySelectorAll('.url-item').forEach(el => el.classList.remove('active'));
            li.classList.add('active');
            renderChartForUrl(item);
        });

        urlList.appendChild(li);

        if (item.alias === activeAlias) {
            renderChartForUrl(item);
        }
    });
}

function renderChartForUrl(urlData) {
    chartTitle.textContent = `Clicks (last 7 days): /${urlData.alias}`;
    const labels = [];
    for (let i = 6; i >= 0; i--) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        labels.push(d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }));
    }

    if (urlChart) {
        urlChart.destroy();
    }

    const ctx = chartCanvas.getContext('2d');
    const gradient = ctx.createLinearGradient(0, 0, 0, 400);
    gradient.addColorStop(0, 'rgba(59, 130, 246, 0.5)');
    gradient.addColorStop(1, 'rgba(59, 130, 246, 0.0)');

    urlChart = new Chart(ctx, {
        type: 'line',
        data: {
            labels: labels,
            datasets: [{
                label: 'Clicks',
                data: urlData.clicks_last_7_days,
                borderColor: '#3b82f6',
                backgroundColor: gradient,
                borderWidth: 3,
                tension: 0.4,
                fill: true,
                pointBackgroundColor: '#fff',
                pointBorderColor: '#3b82f6',
                pointBorderWidth: 2,
                pointRadius: 4,
                pointHoverRadius: 6
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: false },
                tooltip: {
                    backgroundColor: 'rgba(30, 41, 59, 0.9)',
                    titleColor: '#fff',
                    bodyColor: '#cbd5e1',
                    padding: 10,
                    cornerRadius: 8,
                    displayColors: false
                }
            },
            scales: {
                y: {
                    beginAtZero: true,
                    ticks: { precision: 0 },
                    grid: { color: 'rgba(255, 255, 255, 0.05)' },
                    border: { display: false }
                },
                x: {
                    grid: { display: false },
                    border: { color: 'rgba(255, 255, 255, 0.1)' }
                }
            },
            animation: {
                duration: 800,
                easing: 'easeOutQuart'
            }
        }
    });
}
