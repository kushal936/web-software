const fileInput = document.getElementById('fileInput');
const statusEl = document.getElementById('status');
const overviewSection = document.getElementById('overview');
const insightsSection = document.getElementById('insights');
const chartsSection = document.getElementById('charts');
const overviewGrid = document.getElementById('overviewGrid');
const insightsList = document.getElementById('insightsList');
const barChartCanvas = document.getElementById('barChart');
const histChartCanvas = document.getElementById('histChart');
const barChartTitle = document.getElementById('barChartTitle');
const histTitle = document.getElementById('histTitle');

fileInput.addEventListener('change', async (event) => {
  const file = event.target.files?.[0];
  if (!file) {
    return;
  }

  try {
    setStatus(`Reading ${file.name}...`);
    const raw = await file.text();
    const rows = parseData(file.name, raw);

    if (!rows.length) {
      throw new Error('The file has no records to analyze.');
    }

    const analysis = analyzeRows(rows);
    renderOverview(analysis);
    renderInsights(analysis);
    renderCharts(analysis);

    overviewSection.classList.remove('hidden');
    insightsSection.classList.remove('hidden');
    chartsSection.classList.remove('hidden');

    setStatus(`Analysis complete: ${analysis.rowCount} records processed.`, true);
  } catch (error) {
    setStatus(`Could not analyze file: ${error.message}`);
    overviewSection.classList.add('hidden');
    insightsSection.classList.add('hidden');
    chartsSection.classList.add('hidden');
  }
});

function setStatus(message, success = false) {
  statusEl.textContent = message;
  statusEl.classList.toggle('good', success);
}

function parseData(filename, raw) {
  if (filename.toLowerCase().endsWith('.json')) {
    return parseJson(raw);
  }
  return parseCsv(raw);
}

function parseJson(raw) {
  const data = JSON.parse(raw);
  if (!Array.isArray(data)) {
    throw new Error('JSON must be an array of objects.');
  }
  return data.filter((item) => item && typeof item === 'object');
}

function parseCsv(raw) {
  const lines = raw
    .trim()
    .split(/\r?\n/)
    .filter((line) => line.trim().length > 0);

  if (lines.length < 2) {
    throw new Error('CSV must include a header row and at least one data row.');
  }

  const headers = splitCsvLine(lines[0]);
  return lines.slice(1).map((line) => {
    const cells = splitCsvLine(line);
    const row = {};
    headers.forEach((header, i) => {
      row[header.trim()] = (cells[i] || '').trim();
    });
    return row;
  });
}

function splitCsvLine(line) {
  const result = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const char = line[i];

    if (char === '"') {
      const next = line[i + 1];
      if (inQuotes && next === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === ',' && !inQuotes) {
      result.push(current);
      current = '';
    } else {
      current += char;
    }
  }

  result.push(current);
  return result;
}

function analyzeRows(rows) {
  const keys = extractKeys(rows);
  const missingCount = countMissing(rows, keys);

  const numericColumns = keys.filter((key) => {
    const values = rows.map((row) => asNumber(row[key])).filter((v) => Number.isFinite(v));
    return values.length >= Math.max(3, Math.floor(rows.length * 0.5));
  });

  const categoricalColumns = keys.filter((key) => !numericColumns.includes(key));

  const numericStats = Object.fromEntries(
    numericColumns.map((col) => {
      const values = rows.map((row) => asNumber(row[col])).filter((v) => Number.isFinite(v));
      return [col, summarizeNumeric(values)];
    })
  );

  const topCategory = pickTopCategory(rows, categoricalColumns);
  const topNumeric = pickTopNumeric(numericStats);

  return {
    rows,
    rowCount: rows.length,
    columnCount: keys.length,
    keys,
    missingCount,
    numericColumns,
    categoricalColumns,
    numericStats,
    topCategory,
    topNumeric,
  };
}

function extractKeys(rows) {
  const keySet = new Set();
  rows.forEach((row) => Object.keys(row).forEach((key) => keySet.add(key)));
  return [...keySet];
}

function countMissing(rows, keys) {
  let missing = 0;
  rows.forEach((row) => {
    keys.forEach((key) => {
      const value = row[key];
      if (value === undefined || value === null || String(value).trim() === '') {
        missing += 1;
      }
    });
  });
  return missing;
}

function asNumber(value) {
  if (typeof value === 'number') {
    return value;
  }
  const parsed = Number(String(value).replace(/,/g, ''));
  return Number.isFinite(parsed) ? parsed : NaN;
}

function summarizeNumeric(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const min = sorted[0];
  const max = sorted[sorted.length - 1];
  const mean = sorted.reduce((sum, v) => sum + v, 0) / sorted.length;
  const median =
    sorted.length % 2 === 0
      ? (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2
      : sorted[Math.floor(sorted.length / 2)];

  return {
    count: values.length,
    min,
    max,
    mean,
    median,
  };
}

function pickTopCategory(rows, columns) {
  for (const col of columns) {
    const freq = new Map();
    rows.forEach((row) => {
      const val = row[col];
      if (val !== undefined && val !== null && String(val).trim() !== '') {
        const normalized = String(val).trim();
        freq.set(normalized, (freq.get(normalized) || 0) + 1);
      }
    });

    if (freq.size > 1) {
      const sorted = [...freq.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8);
      return { column: col, values: sorted };
    }
  }
  return null;
}

function pickTopNumeric(stats) {
  const entries = Object.entries(stats);
  if (!entries.length) {
    return null;
  }

  return entries
    .map(([name, stat]) => ({ name, spread: stat.max - stat.min, ...stat }))
    .sort((a, b) => b.spread - a.spread)[0];
}

function renderOverview(analysis) {
  const metrics = [
    ['Rows', analysis.rowCount],
    ['Columns', analysis.columnCount],
    ['Numeric Columns', analysis.numericColumns.length],
    ['Categorical Columns', analysis.categoricalColumns.length],
    ['Missing Values', analysis.missingCount],
  ];

  overviewGrid.innerHTML = metrics
    .map(
      ([label, value]) =>
        `<div class="metric"><div class="label">${label}</div><div class="value">${value}</div></div>`
    )
    .join('');
}

function renderInsights(analysis) {
  const items = [];

  items.push(
    `This dataset contains ${analysis.rowCount} rows across ${analysis.columnCount} columns.`
  );

  if (analysis.missingCount > 0) {
    items.push(
      `There are ${analysis.missingCount} missing values, so you may want to clean those before making major decisions.`
    );
  } else {
    items.push('Great news: no missing values were detected.');
  }

  if (analysis.topCategory) {
    const [topLabel, topCount] = analysis.topCategory.values[0];
    items.push(
      `In “${analysis.topCategory.column}”, the most common value is “${topLabel}” (${topCount} rows).`
    );
  }

  if (analysis.topNumeric) {
    items.push(
      `The numeric field with the widest spread is “${analysis.topNumeric.name}”, ranging from ${formatNumber(
        analysis.topNumeric.min
      )} to ${formatNumber(analysis.topNumeric.max)}.`
    );
    items.push(
      `For “${analysis.topNumeric.name}”, the average is ${formatNumber(
        analysis.topNumeric.mean
      )} and the median is ${formatNumber(analysis.topNumeric.median)}.`
    );
  }

  insightsList.innerHTML = items.map((item) => `<li>${item}</li>`).join('');
}

function formatNumber(value) {
  return Number(value).toLocaleString(undefined, { maximumFractionDigits: 2 });
}

function renderCharts(analysis) {
  if (analysis.topCategory) {
    barChartTitle.textContent = `Category Frequency: ${analysis.topCategory.column}`;
    drawBarChart(barChartCanvas, analysis.topCategory.values.map(([label, count]) => ({ label, value: count })));
  } else {
    barChartTitle.textContent = 'Category Frequency (not enough categorical variation)';
    clearCanvas(barChartCanvas, 'No categorical chart available');
  }

  if (analysis.topNumeric) {
    histTitle.textContent = `Distribution: ${analysis.topNumeric.name}`;
    const values = analysis.rows
      .map((row) => asNumber(row[analysis.topNumeric.name]))
      .filter((v) => Number.isFinite(v));
    drawHistogram(histChartCanvas, values, 8);
  } else {
    histTitle.textContent = 'Numeric Distribution (no numeric columns found)';
    clearCanvas(histChartCanvas, 'No numeric chart available');
  }
}

function clearCanvas(canvas, message) {
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#6b7280';
  ctx.font = '16px sans-serif';
  ctx.fillText(message, 20, 40);
}

function drawBarChart(canvas, data) {
  const ctx = canvas.getContext('2d');
  const { width, height } = canvas;
  ctx.clearRect(0, 0, width, height);

  const margin = { top: 20, right: 20, bottom: 70, left: 45 };
  const chartW = width - margin.left - margin.right;
  const chartH = height - margin.top - margin.bottom;
  const maxVal = Math.max(...data.map((d) => d.value), 1);

  ctx.strokeStyle = '#9ca3af';
  ctx.beginPath();
  ctx.moveTo(margin.left, margin.top);
  ctx.lineTo(margin.left, margin.top + chartH);
  ctx.lineTo(margin.left + chartW, margin.top + chartH);
  ctx.stroke();

  const barWidth = chartW / data.length;
  data.forEach((d, i) => {
    const h = (d.value / maxVal) * (chartH - 10);
    const x = margin.left + i * barWidth + 6;
    const y = margin.top + chartH - h;

    ctx.fillStyle = '#3b82f6';
    ctx.fillRect(x, y, barWidth - 12, h);

    ctx.fillStyle = '#111827';
    ctx.font = '12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(d.value), x + (barWidth - 12) / 2, y - 6);

    const label = d.label.length > 11 ? `${d.label.slice(0, 11)}…` : d.label;
    ctx.save();
    ctx.translate(x + (barWidth - 12) / 2, margin.top + chartH + 18);
    ctx.rotate(-0.5);
    ctx.fillStyle = '#374151';
    ctx.fillText(label, 0, 0);
    ctx.restore();
  });
}

function drawHistogram(canvas, values, binsCount) {
  const ctx = canvas.getContext('2d');
  const { width, height } = canvas;
  ctx.clearRect(0, 0, width, height);

  const margin = { top: 20, right: 20, bottom: 50, left: 45 };
  const chartW = width - margin.left - margin.right;
  const chartH = height - margin.top - margin.bottom;

  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const binSize = span / binsCount;
  const bins = new Array(binsCount).fill(0);

  values.forEach((v) => {
    const index = Math.min(Math.floor((v - min) / binSize), binsCount - 1);
    bins[index] += 1;
  });

  const maxCount = Math.max(...bins, 1);

  ctx.strokeStyle = '#9ca3af';
  ctx.beginPath();
  ctx.moveTo(margin.left, margin.top);
  ctx.lineTo(margin.left, margin.top + chartH);
  ctx.lineTo(margin.left + chartW, margin.top + chartH);
  ctx.stroke();

  const barWidth = chartW / binsCount;
  bins.forEach((count, i) => {
    const h = (count / maxCount) * (chartH - 10);
    const x = margin.left + i * barWidth + 4;
    const y = margin.top + chartH - h;

    ctx.fillStyle = '#10b981';
    ctx.fillRect(x, y, barWidth - 8, h);
  });

  ctx.fillStyle = '#374151';
  ctx.font = '12px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`Min: ${formatNumber(min)}`, margin.left, height - 12);
  ctx.textAlign = 'right';
  ctx.fillText(`Max: ${formatNumber(max)}`, width - margin.right, height - 12);
}
