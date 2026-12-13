import * as XLSX from 'xlsx';
import { FeedbackSubmission } from '../types/feedback';

const SPREADSHEET_TITLE = 'STOPWASH Customer Feedback Backup';
const FOLDER_NAME = 'STOPWASH Backups';

function avgScore(record: FeedbackSubmission): number | '' {
  const vals = [
    record.serviceQualityRating,
    record.customerServiceRating,
    record.outletQualityRating,
  ].filter((v) => v > 0);
  if (vals.length === 0) return '';
  return Number((vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(2));
}

function formatDateParts(iso: string): { date: string; time: string } {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) {
    return { date: iso.slice(0, 10), time: '' };
  }
  const date = d.toISOString().slice(0, 10);
  const time = d.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
  return { date, time };
}

async function driveFetch(url: string, accessToken: string, init?: RequestInit) {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Google Drive/Sheets API error (${res.status}): ${errText}`);
  }
  return res.json();
}

async function ensureBackupFolder(accessToken: string): Promise<string | null> {
  const q = encodeURIComponent(
    `name = '${FOLDER_NAME}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`
  );
  const searchRes = await driveFetch(
    `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name)`,
    accessToken
  );
  if (searchRes.files && searchRes.files.length > 0) {
    return searchRes.files[0].id as string;
  }

  const created = await driveFetch(
    'https://www.googleapis.com/drive/v3/files?fields=id',
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        name: FOLDER_NAME,
        mimeType: 'application/vnd.google-apps.folder',
      }),
    }
  );
  return (created.id as string) || null;
}

interface SheetTabMap {
  dashboardId: number;
  recordsId: number;
  logId: number;
}

async function getSpreadsheetTabs(
  accessToken: string,
  spreadsheetId: string
): Promise<SheetTabMap> {
  const meta = await driveFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}?fields=sheets.properties(sheetId,title)`,
    accessToken
  );
  const sheets = (meta.sheets || []) as {
    properties: { sheetId: number; title: string };
  }[];

  const findTab = (name: string) =>
    sheets.find((s) => s.properties.title === name)?.properties.sheetId;

  let dashboardId = findTab('Executive Dashboard');
  let recordsId = findTab('Feedback Records');
  let logId = findTab('Daily Backup Log');

  const addRequests: object[] = [];
  if (dashboardId === undefined) {
    addRequests.push({
      addSheet: { properties: { title: 'Executive Dashboard', index: 0 } },
    });
  }
  if (recordsId === undefined) {
    addRequests.push({
      addSheet: {
        properties: {
          title: 'Feedback Records',
          gridProperties: { frozenRowCount: 1 },
        },
      },
    });
  }
  if (logId === undefined) {
    addRequests.push({
      addSheet: {
        properties: {
          title: 'Daily Backup Log',
          gridProperties: { frozenRowCount: 1 },
        },
      },
    });
  }

  if (addRequests.length > 0) {
    const res = await driveFetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`,
      accessToken,
      {
        method: 'POST',
        body: JSON.stringify({ requests: addRequests }),
      }
    );
    for (const reply of res.replies || []) {
      const added = reply?.addSheet?.properties;
      if (!added) continue;
      if (added.title === 'Executive Dashboard') dashboardId = added.sheetId;
      if (added.title === 'Feedback Records') recordsId = added.sheetId;
      if (added.title === 'Daily Backup Log') logId = added.sheetId;
    }
  }

  return {
    dashboardId: dashboardId ?? 0,
    recordsId: recordsId ?? 1,
    logId: logId ?? 2,
  };
}

async function refreshExecutiveDashboard(
  accessToken: string,
  spreadsheetId: string,
  tabs: SheetTabMap,
  outletNames: string[],
  nowIso: string,
  syncMode: string
): Promise<void> {
  // 1. Clear Executive Dashboard A1:H80 cleanly before writing exact rows
  await driveFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(
      "'Executive Dashboard'!A1:H80"
    )}:clear`,
    accessToken,
    { method: 'POST', body: JSON.stringify({}) }
  );

  const uniqueOutlets = Array.from(new Set(outletNames.filter(Boolean))).sort();

  const summaryRows: (string | number)[][] = [
    ['STOPWASH.lk — Customer Feedback Backup Dashboard', '', '', '', '', '', '', ''],
    ['Automated Record Management & Outlet Quality Reporting', '', '', '', '', '', '', ''],
    ['', '', '', '', '', '', '', ''],
    ['KEY PERFORMANCE METRIC', 'VALUE', 'BENCHMARK / NOTES', '', '', '', '', ''],
    ['Total Customer Responses', "=COUNTA('Feedback Records'!A2:A)", 'All logged tablet responses', '', '', '', '', ''],
    ['Happy Responses', '=COUNTIF(\'Feedback Records\'!E2:E,"happy")', 'Satisfied customers', '', '', '', '', ''],
    ['Neutral Responses', '=COUNTIF(\'Feedback Records\'!E2:E,"neutral")', 'Average experience', '', '', '', '', ''],
    ['Sad Responses', '=COUNTIF(\'Feedback Records\'!E2:E,"sad")', 'Needs manager follow-up', '', '', '', '', ''],
    ['Customer Happiness Rate', '=IFERROR(B6/B5,0)', 'Target >= 85%', '', '', '', '', ''],
    ['Avg Wash & Service Quality (1-5)', '=IFERROR(AVERAGEIF(\'Feedback Records\'!F2:F,">0"),0)', 'Exterior shine & care', '', '', '', '', ''],
    ['Avg Customer Service (1-5)', '=IFERROR(AVERAGEIF(\'Feedback Records\'!G2:G,">0"),0)', 'Team friendliness', '', '', '', '', ''],
    ['Avg Speed & Outlet Quality (1-5)', '=IFERROR(AVERAGEIF(\'Feedback Records\'!H2:H,">0"),0)', 'Turnaround & comfort', '', '', '', '', ''],
    ['', '', '', '', '', '', '', ''],
    ['Last Backup Sync', nowIso, `Mode: ${syncMode}`, '', '', '', '', ''],
    ['', '', '', '', '', '', '', ''],
    ['OUTLET BREAKDOWN', 'TOTAL', 'HAPPY', 'NEUTRAL', 'SAD', 'HAPPINESS %', 'AVG SERVICE ★', 'AVG STAFF ★'],
  ];

  uniqueOutlets.forEach((outlet, idx) => {
    const rowNum = 17 + idx; // 1-indexed sheet row
    summaryRows.push([
      outlet,
      `=COUNTIF('Feedback Records'!$D$2:$D,A${rowNum})`,
      `=COUNTIFS('Feedback Records'!$D$2:$D,A${rowNum},'Feedback Records'!$E$2:$E,"happy")`,
      `=COUNTIFS('Feedback Records'!$D$2:$D,A${rowNum},'Feedback Records'!$E$2:$E,"neutral")`,
      `=COUNTIFS('Feedback Records'!$D$2:$D,A${rowNum},'Feedback Records'!$E$2:$E,"sad")`,
      `=IFERROR(C${rowNum}/B${rowNum},0)`,
      `=IFERROR(AVERAGEIFS('Feedback Records'!$F$2:$F,'Feedback Records'!$D$2:$D,A${rowNum},'Feedback Records'!$F$2:$F,">0"),0)`,
      `=IFERROR(AVERAGEIFS('Feedback Records'!$G$2:$G,'Feedback Records'!$D$2:$D,A${rowNum},'Feedback Records'!$G$2:$G,">0"),0)`,
    ]);
  });

  const endRow = summaryRows.length;
  await driveFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values:batchUpdate`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        valueInputOption: 'USER_ENTERED',
        data: [
          {
            range: `'Executive Dashboard'!A1:H${endRow}`,
            values: summaryRows,
          },
          {
            range: "'Feedback Records'!A1:L1",
            values: [
              [
                'Submission ID',
                'Date',
                'Time',
                'Outlet',
                'Sentiment',
                'Wash & Service Quality (★)',
                'Customer Service (★)',
                'Speed & Outlet Quality (★)',
                'Overall Avg',
                'Phone Number',
                'Customer Comment',
                'Sync Source',
              ],
            ],
          },
          {
            range: "'Daily Backup Log'!A1:F1",
            values: [
              [
                'Backup Date',
                'Timestamp',
                'New Records Added',
                'Total Records in Sheet',
                'Sync Mode',
                'Status',
              ],
            ],
          },
        ],
      }),
    }
  );

  // 2. Apply STOPWASH Navy Blue (#0B1F3A) + Lime Green (#A3E635) formatting
  const navyBg = { red: 0.043, green: 0.122, blue: 0.227 };
  const limeBg = { red: 0.639, green: 0.902, blue: 0.208 };
  const whiteText = { red: 1, green: 1, blue: 1 };
  const navyText = { red: 0.043, green: 0.122, blue: 0.227 };
  const dashId = tabs.dashboardId;

  const formatRequests: object[] = [
    {
      unmergeCells: {
        range: { sheetId: dashId, startRowIndex: 0, endRowIndex: 2, startColumnIndex: 0, endColumnIndex: 8 },
      },
    },
    {
      mergeCells: {
        range: { sheetId: dashId, startRowIndex: 0, endRowIndex: 1, startColumnIndex: 0, endColumnIndex: 8 },
        mergeType: 'MERGE_ALL',
      },
    },
    {
      mergeCells: {
        range: { sheetId: dashId, startRowIndex: 1, endRowIndex: 2, startColumnIndex: 0, endColumnIndex: 8 },
        mergeType: 'MERGE_ALL',
      },
    },
    {
      repeatCell: {
        range: { sheetId: dashId, startRowIndex: 0, endRowIndex: 1, startColumnIndex: 0, endColumnIndex: 8 },
        cell: {
          userEnteredFormat: {
            backgroundColor: navyBg,
            textFormat: { foregroundColor: whiteText, fontSize: 15, bold: true },
            verticalAlignment: 'MIDDLE',
          },
        },
        fields: 'userEnteredFormat(backgroundColor,textFormat,verticalAlignment)',
      },
    },
    {
      repeatCell: {
        range: { sheetId: dashId, startRowIndex: 1, endRowIndex: 2, startColumnIndex: 0, endColumnIndex: 8 },
        cell: {
          userEnteredFormat: {
            backgroundColor: limeBg,
            textFormat: { foregroundColor: navyText, fontSize: 10, bold: true },
            verticalAlignment: 'MIDDLE',
          },
        },
        fields: 'userEnteredFormat(backgroundColor,textFormat,verticalAlignment)',
      },
    },
    {
      repeatCell: {
        range: { sheetId: dashId, startRowIndex: 3, endRowIndex: 4, startColumnIndex: 0, endColumnIndex: 3 },
        cell: {
          userEnteredFormat: {
            backgroundColor: navyBg,
            textFormat: { foregroundColor: whiteText, fontSize: 10, bold: true },
          },
        },
        fields: 'userEnteredFormat(backgroundColor,textFormat)',
      },
    },
    {
      repeatCell: {
        range: { sheetId: dashId, startRowIndex: 8, endRowIndex: 9, startColumnIndex: 1, endColumnIndex: 2 },
        cell: {
          userEnteredFormat: {
            numberFormat: { type: 'PERCENT', pattern: '0.0%' },
            textFormat: { bold: true },
          },
        },
        fields: 'userEnteredFormat(numberFormat,textFormat)',
      },
    },
    {
      repeatCell: {
        range: { sheetId: dashId, startRowIndex: 9, endRowIndex: 12, startColumnIndex: 1, endColumnIndex: 2 },
        cell: {
          userEnteredFormat: {
            numberFormat: { type: 'NUMBER', pattern: '0.00' },
            textFormat: { bold: true },
          },
        },
        fields: 'userEnteredFormat(numberFormat,textFormat)',
      },
    },
    // Outlet Breakdown Header Row (Row 16 -> index 15)
    {
      repeatCell: {
        range: { sheetId: dashId, startRowIndex: 15, endRowIndex: 16, startColumnIndex: 0, endColumnIndex: 8 },
        cell: {
          userEnteredFormat: {
            backgroundColor: navyBg,
            textFormat: { foregroundColor: whiteText, fontSize: 10, bold: true },
          },
        },
        fields: 'userEnteredFormat(backgroundColor,textFormat)',
      },
    },
    // Records & Log Header Rows
    {
      repeatCell: {
        range: { sheetId: tabs.recordsId, startRowIndex: 0, endRowIndex: 1, startColumnIndex: 0, endColumnIndex: 12 },
        cell: {
          userEnteredFormat: {
            backgroundColor: navyBg,
            textFormat: { foregroundColor: whiteText, fontSize: 10, bold: true },
            verticalAlignment: 'MIDDLE',
          },
        },
        fields: 'userEnteredFormat(backgroundColor,textFormat,verticalAlignment)',
      },
    },
    {
      repeatCell: {
        range: { sheetId: tabs.logId, startRowIndex: 0, endRowIndex: 1, startColumnIndex: 0, endColumnIndex: 6 },
        cell: {
          userEnteredFormat: {
            backgroundColor: navyBg,
            textFormat: { foregroundColor: whiteText, fontSize: 10, bold: true },
            verticalAlignment: 'MIDDLE',
          },
        },
        fields: 'userEnteredFormat(backgroundColor,textFormat,verticalAlignment)',
      },
    },
    {
      updateDimensionProperties: {
        range: { sheetId: dashId, dimension: 'COLUMNS', startIndex: 0, endIndex: 1 },
        properties: { pixelSize: 250 },
        fields: 'pixelSize',
      },
    },
    {
      updateDimensionProperties: {
        range: { sheetId: dashId, dimension: 'COLUMNS', startIndex: 1, endIndex: 8 },
        properties: { pixelSize: 135 },
        fields: 'pixelSize',
      },
    },
    {
      updateDimensionProperties: {
        range: { sheetId: tabs.recordsId, dimension: 'COLUMNS', startIndex: 0, endIndex: 12 },
        properties: { pixelSize: 150 },
        fields: 'pixelSize',
      },
    },
    {
      updateDimensionProperties: {
        range: { sheetId: tabs.logId, dimension: 'COLUMNS', startIndex: 0, endIndex: 6 },
        properties: { pixelSize: 175 },
        fields: 'pixelSize',
      },
    },
  ];

  if (uniqueOutlets.length > 0) {
    formatRequests.push(
      {
        repeatCell: {
          range: {
            sheetId: dashId,
            startRowIndex: 16,
            endRowIndex: 16 + uniqueOutlets.length,
            startColumnIndex: 5,
            endColumnIndex: 6,
          },
          cell: {
            userEnteredFormat: {
              numberFormat: { type: 'PERCENT', pattern: '0.0%' },
              textFormat: { bold: true },
            },
          },
          fields: 'userEnteredFormat(numberFormat,textFormat)',
        },
      },
      {
        repeatCell: {
          range: {
            sheetId: dashId,
            startRowIndex: 16,
            endRowIndex: 16 + uniqueOutlets.length,
            startColumnIndex: 6,
            endColumnIndex: 8,
          },
          cell: {
            userEnteredFormat: {
              numberFormat: { type: 'NUMBER', pattern: '0.00' },
            },
          },
          fields: 'userEnteredFormat(numberFormat)',
        },
      }
    );
  }

  await driveFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({ requests: formatRequests }),
    }
  );
}

export async function findOrCreateBackupSpreadsheet(
  accessToken: string,
  preferredId?: string
): Promise<{ spreadsheetId: string; spreadsheetUrl: string; createdNew: boolean }> {
  // 1. Check preferred spreadsheet ID if saved
  if (preferredId) {
    try {
      const file = await driveFetch(
        `https://www.googleapis.com/drive/v3/files/${preferredId}?fields=id,name,webViewLink,trashed`,
        accessToken
      );
      if (file && !file.trashed) {
        return {
          spreadsheetId: file.id,
          spreadsheetUrl:
            file.webViewLink || `https://docs.google.com/spreadsheets/d/${file.id}`,
          createdNew: false,
        };
      }
    } catch {
      // Preferred file no longer accessible; search or recreate
    }
  }

  // 2. Search Drive for existing STOPWASH backup spreadsheet created by this app
  const q = encodeURIComponent(
    `name = '${SPREADSHEET_TITLE}' and mimeType = 'application/vnd.google-apps.spreadsheet' and trashed = false`
  );
  const searchRes = await driveFetch(
    `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name,webViewLink)`,
    accessToken
  );
  if (searchRes.files && searchRes.files.length > 0) {
    const file = searchRes.files[0];
    return {
      spreadsheetId: file.id,
      spreadsheetUrl:
        file.webViewLink || `https://docs.google.com/spreadsheets/d/${file.id}`,
      createdNew: false,
    };
  }

  // 3. Create formatted 3-tab STOPWASH Spreadsheet
  const created = await driveFetch(
    'https://sheets.googleapis.com/v4/spreadsheets',
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        properties: {
          title: SPREADSHEET_TITLE,
          locale: 'en_US',
        },
        sheets: [
          {
            properties: {
              sheetId: 0,
              title: 'Executive Dashboard',
              gridProperties: { rowCount: 100, columnCount: 8 },
            },
          },
          {
            properties: {
              sheetId: 1,
              title: 'Feedback Records',
              gridProperties: {
                rowCount: 1000,
                columnCount: 12,
                frozenRowCount: 1,
              },
            },
          },
          {
            properties: {
              sheetId: 2,
              title: 'Daily Backup Log',
              gridProperties: {
                rowCount: 365,
                columnCount: 6,
                frozenRowCount: 1,
              },
            },
          },
        ],
      }),
    }
  );

  const spreadsheetId = created.spreadsheetId as string;
  const spreadsheetUrl =
    (created.spreadsheetUrl as string) ||
    `https://docs.google.com/spreadsheets/d/${spreadsheetId}`;

  // Move into STOPWASH Backups folder on Drive
  try {
    const folderId = await ensureBackupFolder(accessToken);
    if (folderId) {
      await driveFetch(
        `https://www.googleapis.com/drive/v3/files/${spreadsheetId}?addParents=${folderId}&fields=id`,
        accessToken,
        { method: 'PATCH', body: JSON.stringify({}) }
      );
    }
  } catch (err) {
    console.warn('Could not move spreadsheet into STOPWASH Backups folder:', err);
  }

  return { spreadsheetId, spreadsheetUrl, createdNew: true };
}

export async function syncFeedbackToGoogleSheet(
  accessToken: string,
  spreadsheetId: string,
  records: FeedbackSubmission[],
  syncMode: 'Manual Sync' | 'Daily Auto-Backup'
): Promise<{
  addedCount: number;
  syncedIds: string[];
  syncedAt: string;
}> {
  const tabs = await getSpreadsheetTabs(accessToken, spreadsheetId);
  const nowIso = new Date().toISOString();
  const todayDate = nowIso.slice(0, 10);

  // 1. Read existing Submission IDs and Outlets from Feedback Records
  let existingRows: string[][] = [];
  try {
    const existingRes = await driveFetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(
        "'Feedback Records'!A2:D"
      )}`,
      accessToken
    );
    existingRows = (existingRes.values as string[][] | undefined) || [];
  } catch {
    existingRows = [];
  }

  const existingIds = new Set<string>(
    existingRows.map((row) => row[0]).filter(Boolean)
  );
  const existingOutlets = existingRows.map((row) => row[3]).filter(Boolean);

  const recordsToAppend = [...records]
    .sort((a, b) => a.createdAtMs - b.createdAtMs)
    .filter((r) => !existingIds.has(r.id));

  // Ensure headers and refresh Executive Dashboard first/together
  const allOutlets = [
    ...existingOutlets,
    ...records.map((r) => r.outletName),
  ];

  // 2. Append new records cleanly to Feedback Records
  if (recordsToAppend.length > 0) {
    // Ensure header row exists before appending so A1:append anchors properly
    await driveFetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(
        "'Feedback Records'!A1:L1"
      )}?valueInputOption=USER_ENTERED`,
      accessToken,
      {
        method: 'PUT',
        body: JSON.stringify({
          values: [
            [
              'Submission ID',
              'Date',
              'Time',
              'Outlet',
              'Sentiment',
              'Wash & Service Quality (★)',
              'Customer Service (★)',
              'Speed & Outlet Quality (★)',
              'Overall Avg',
              'Phone Number',
              'Customer Comment',
              'Sync Source',
            ],
          ],
        }),
      }
    );

    const rows = recordsToAppend.map((r) => {
      const { date, time } = formatDateParts(r.clientCreatedAt);
      return [
        r.id,
        date,
        time,
        r.outletName,
        r.sentiment,
        r.serviceQualityRating > 0 ? r.serviceQualityRating : '',
        r.customerServiceRating > 0 ? r.customerServiceRating : '',
        r.outletQualityRating > 0 ? r.outletQualityRating : '',
        avgScore(r),
        r.phoneNumber || '',
        r.comment || '',
        r.syncedToFirestore ? 'Firebase + Kiosk' : 'Tablet Offline Queue',
      ];
    });

    await driveFetch(
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(
        "'Feedback Records'!A1"
      )}:append?valueInputOption=USER_ENTERED`,
      accessToken,
      {
        method: 'POST',
        body: JSON.stringify({ values: rows }),
      }
    );
  }

  // 3. Refresh Executive Dashboard KPI formulas, Outlet Breakdown, and formatting on EVERY sync
  await refreshExecutiveDashboard(
    accessToken,
    spreadsheetId,
    tabs,
    allOutlets,
    nowIso,
    syncMode
  );

  // 4. Append Daily Backup Log entry
  const totalInSheet = existingIds.size + recordsToAppend.length;
  await driveFetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(
      "'Daily Backup Log'!A1"
    )}:append?valueInputOption=USER_ENTERED`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        values: [
          [
            todayDate,
            nowIso,
            recordsToAppend.length,
            totalInSheet,
            syncMode,
            'Completed',
          ],
        ],
      }),
    }
  );

  return {
    addedCount: recordsToAppend.length,
    syncedIds: recordsToAppend.map((r) => r.id),
    syncedAt: nowIso,
  };
}

export function downloadFormattedExcel(records: FeedbackSubmission[]): void {
  const wb = XLSX.utils.book_new();

  const total = records.length;
  const happy = records.filter((r) => r.sentiment === 'happy').length;
  const neutral = records.filter((r) => r.sentiment === 'neutral').length;
  const sad = records.filter((r) => r.sentiment === 'sad').length;

  const avgMetric = (getter: (r: FeedbackSubmission) => number) => {
    const valid = records.map(getter).filter((v) => v > 0);
    if (valid.length === 0) return 0;
    return Number((valid.reduce((a, b) => a + b, 0) / valid.length).toFixed(2));
  };

  const summaryRows = [
    ['STOPWASH Customer Feedback Backup Report'],
    ['Generated At', new Date().toISOString()],
    [],
    ['Metric', 'Value'],
    ['Total Responses', total],
    ['Happy Responses', happy],
    ['Neutral Responses', neutral],
    ['Sad Responses', sad],
    ['Happiness Rate (%)', total > 0 ? Number(((happy / total) * 100).toFixed(1)) : 0],
    ['Avg Wash & Service Quality (1-5)', avgMetric((r) => r.serviceQualityRating)],
    ['Avg Customer Service (1-5)', avgMetric((r) => r.customerServiceRating)],
    ['Avg Speed & Outlet Quality (1-5)', avgMetric((r) => r.outletQualityRating)],
  ];

  const summarySheet = XLSX.utils.aoa_to_sheet(summaryRows);
  summarySheet['!cols'] = [{ wch: 30 }, { wch: 24 }];
  XLSX.utils.book_append_sheet(wb, summarySheet, 'Executive Summary');

  const recordRows = records.map((r) => {
    const { date, time } = formatDateParts(r.clientCreatedAt);
    return {
      'Submission ID': r.id,
      Date: date,
      Time: time,
      Outlet: r.outletName,
      Sentiment: r.sentiment.toUpperCase(),
      'Service Quality': r.serviceQualityRating || '',
      'Customer Service': r.customerServiceRating || '',
      'Outlet Quality': r.outletQualityRating || '',
      'Overall Avg': avgScore(r),
      'Phone Number': r.phoneNumber || '',
      Comment: r.comment || '',
      'Firebase Synced': r.syncedToFirestore ? 'Yes' : 'Queued',
      'Drive Sheet Synced': r.syncedToSheets ? 'Yes' : 'Pending',
    };
  });

  const recordsSheet = XLSX.utils.json_to_sheet(recordRows);
  recordsSheet['!cols'] = [
    { wch: 24 },
    { wch: 12 },
    { wch: 11 },
    { wch: 24 },
    { wch: 11 },
    { wch: 15 },
    { wch: 16 },
    { wch: 15 },
    { wch: 12 },
    { wch: 18 },
    { wch: 34 },
    { wch: 15 },
    { wch: 18 },
  ];
  XLSX.utils.book_append_sheet(wb, recordsSheet, 'Feedback Records');

  const dateTag = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(wb, `STOPWASH_Feedback_Backup_${dateTag}.xlsx`);
}
