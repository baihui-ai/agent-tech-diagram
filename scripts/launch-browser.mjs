import {access} from 'node:fs/promises';

const SYSTEM_BROWSERS = [
  process.env.CHROME_PATH,
  process.env.CHROMIUM_PATH,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/usr/bin/microsoft-edge',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
].filter(Boolean);

/** Launch headless Chromium via explicit path, installed system Chrome/Edge, or Playwright bundled Chromium. */
export async function launchChromium(chromium, browserPath) {
  if (browserPath) {
    return chromium.launch({headless: true, executablePath: browserPath});
  }
  const attempts = [];
  for (const candidate of SYSTEM_BROWSERS) {
    try {
      await access(candidate);
      attempts.push({executablePath: candidate});
      break;
    } catch {}
  }
  attempts.push({}, {channel: 'chrome'}, {channel: 'msedge'});
  let lastError;
  for (const opts of attempts) {
    try {
      return await chromium.launch({headless: true, ...opts});
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError ?? Error('未找到可用 Chrome/Edge/Chromium');
}
