#!/usr/bin/env node
// Generates every blog list on the site from posts.json, the single source.
//
//   node generate-posts.mjs           rewrite the generated regions
//   node generate-posts.mjs --check   fail if any region is out of date
//
// This is a dev tool only: the site stays no-build and the output is plain
// static HTML/XML/text, so no-JS and SEO behaviour are unchanged. Each target
// file carries posts:begin / posts:end marker comments and only the region
// between them is rewritten. Two exceptions, both in blogs/index.html: the
// JSON-LD blogPost array cannot hold marker comments (they would break the
// JSON and its CSP hash), so it is located by its "blogPost" key, and the
// CSP hash of that inline script is recomputed after it changes.
//
// In feed.xml the markers wrap all items, because blog and hand-written
// items interleave by date. Hand-written items between the markers are kept
// verbatim and re-sorted by pubDate; only an item whose link and GUID both
// equal a post URL counts as a blog item and is regenerated, so a
// hand-written announcement linking to a post is kept. Add new hand-written
// feed items between the markers too, indented like the existing ones, with
// a unique GUID and an RFC 822 pubDate.
//
// posts.json fields per post: slug, title, date (YYYY-MM-DD), readMinutes,
// summary (the list lede), llmsDescription (the longer llms-full.txt line,
// Markdown by design and emitted as written), and optional feedDescription
// (defaults to summary). The post page must exist and its title, date and
// read time must match posts.json, and every blogs/<slug>/ page must have
// an entry, so the lists can never point at a missing or drifted page.

import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const SITE = 'https://hitesh22rana.github.io';
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const FIELDS = new Set(['slug', 'title', 'date', 'readMinutes', 'summary', 'feedDescription', 'llmsDescription']);

function fail(message) {
  throw new Error(message);
}

function loadPosts() {
  let posts;
  try {
    posts = JSON.parse(readFileSync(join(root, 'posts.json'), 'utf8'));
  } catch (error) {
    fail(`posts.json: ${error.message}`);
  }
  if (!Array.isArray(posts) || posts.length === 0) {
    fail('posts.json: expected a non-empty array of posts');
  }
  const slugs = new Set();
  for (const [index, post] of posts.entries()) {
    const where = `posts.json entry ${index + 1}`;
    if (post === null || typeof post !== 'object' || Array.isArray(post)) {
      fail(`${where}: expected an object`);
    }
    for (const key of Object.keys(post)) {
      if (!FIELDS.has(key)) fail(`${where}: unknown field "${key}"`);
    }
    const textFields = ['slug', 'title', 'date', 'summary', 'llmsDescription'];
    if (post.feedDescription !== undefined) textFields.push('feedDescription');
    for (const field of textFields) {
      const value = post[field];
      if (typeof value !== 'string' || value.trim() === '' || value !== value.trim()) {
        fail(`${where}: "${field}" must be a non-empty string without surrounding space`);
      }
      if (/[\r\n]/.test(value)) fail(`${where}: "${field}" must be a single line`);
      if (value.includes('\u2014')) fail(`${where}: "${field}" contains an em dash`);
      if (value.includes('posts:begin') || value.includes('posts:end')) {
        fail(`${where}: "${field}" contains a generator marker`);
      }
      if (!value.isWellFormed() || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/.test(value)) {
        fail(`${where}: "${field}" contains characters that are invalid in XML`);
      }
    }
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(post.slug)) {
      fail(`${where}: slug "${post.slug}" must be lowercase words joined by single hyphens`);
    }
    if (slugs.has(post.slug)) fail(`${where}: duplicate slug "${post.slug}"`);
    slugs.add(post.slug);
    parseDate(post.date, where);
    if (!Number.isInteger(post.readMinutes) || post.readMinutes < 1 || post.readMinutes > 999) {
      fail(`${where}: "readMinutes" must be an integer between 1 and 999`);
    }
    const pagePath = join(root, 'blogs', post.slug, 'index.html');
    if (!existsSync(pagePath)) {
      fail(`${where}: blogs/${post.slug}/index.html does not exist, write the post page first`);
    }
    const page = readFileSync(pagePath, 'utf8');
    const expected = [
      `<title>${escapeText(post.title)} | Hitesh Rana</title>`,
      `<meta property="article:published_time" content="${post.date}">`,
      `"datePublished": "${post.date}"`,
      `<time datetime="${post.date}">${metaDate(post)}</time>`,
      `<span>${post.readMinutes} min read</span>`,
    ];
    for (const fragment of expected) {
      if (!page.includes(fragment)) {
        fail(`${where}: blogs/${post.slug}/index.html does not match posts.json, missing ${fragment}`);
      }
    }
  }
  const pageSlugs = readdirSync(join(root, 'blogs'), { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && existsSync(join(root, 'blogs', entry.name, 'index.html')))
    .map((entry) => entry.name);
  for (const slug of pageSlugs) {
    if (!slugs.has(slug)) fail(`blogs/${slug}/index.html has no posts.json entry`);
  }
  return posts;
}

function parseDate(date, where = 'date') {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match) fail(`${where}: date "${date}" must be YYYY-MM-DD`);
  const [, year, month, day] = match.map(Number);
  if (year < 1000) fail(`${where}: date "${date}" year must be 1000 or later`);
  const utc = new Date(Date.UTC(2000, month - 1, day));
  utc.setUTCFullYear(year); // Date.UTC alone maps years 0-99 onto 1900-1999
  if (utc.getUTCFullYear() !== year || utc.getUTCMonth() !== month - 1 || utc.getUTCDate() !== day) {
    fail(`${where}: date "${date}" is not a real calendar date`);
  }
  return { year, month, day, weekday: utc.getUTCDay() };
}

// Newest first. ISO dates sort chronologically as strings, and the sort is
// stable, so posts sharing a date keep their posts.json order.
function newestFirst(posts) {
  return [...posts].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}

function oldestFirst(posts) {
  return [...posts].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

function escapeText(value) {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function escapeMarkdownTitle(value) {
  return value.replace(/([\\`*_\[\]<>])/g, '\\$1');
}

function jsonString(value) {
  // The JSON-LD sits inside a script element, so a literal "<" could close
  // it early. Escape it; JSON parsers read the same string back.
  return JSON.stringify(value).replace(/</g, '\\u003c');
}

function postUrl(post) {
  return `${SITE}/blogs/${post.slug}/`;
}

function metaDate(post) {
  const { year, month, day } = parseDate(post.date);
  return `${day} ${MONTHS[month - 1]} ${year}`;
}

function feedDate(post) {
  const { year, month, day, weekday } = parseDate(post.date);
  const paddedDay = String(day).padStart(2, '0');
  return `${WEEKDAYS[weekday]}, ${paddedDay} ${MONTHS[month - 1]} ${year} 00:00:00 +0530`;
}

// Midnight IST on the post date, for sorting against hand-written feed items.
function feedInstant(post) {
  const { year, month, day } = parseDate(post.date);
  return Date.UTC(year, month - 1, day) - (5 * 60 + 30) * 60 * 1000;
}

function blogListItems(posts, { heading, hrefPrefix }) {
  return newestFirst(posts).map((post) => [
    '            <li>',
    `              <${heading} class="blog-title"><a href="${hrefPrefix}${post.slug}/">${escapeText(post.title)} <span aria-hidden="true">\u2197</span></a></${heading}>`,
    `              <p>${escapeText(post.summary)}</p>`,
    `              <p class="post-meta"><time datetime="${post.date}">${metaDate(post)}</time><span class="meta-sep" aria-hidden="true"> \u00b7 </span><span>${post.readMinutes} min read</span></p>`,
    '            </li>',
  ].join('\n')).join('\n');
}

function blogPostJsonLd(posts) {
  return newestFirst(posts).map((post) => (
    `    { "@type": "BlogPosting", "headline": ${jsonString(post.title)}, "url": ${jsonString(postUrl(post))}, "datePublished": ${jsonString(post.date)} }`
  )).join(',\n');
}

function feedBlogItem(post) {
  const url = postUrl(post);
  return [
    '    <item>',
    `      <title>${escapeText(post.title)}</title>`,
    `      <link>${url}</link>`,
    `      <guid isPermaLink="true">${url}</guid>`,
    `      <pubDate>${feedDate(post)}</pubDate>`,
    `      <description>${escapeText(post.feedDescription ?? post.summary)}</description>`,
    '    </item>',
  ].join('\n');
}

// Strict RFC 822 date for hand-written feed items. Date.parse alone rolls
// invalid dates over (30 Feb becomes 2 Mar) and accepts other formats.
function parseFeedDate(value) {
  const match = /^(Mon|Tue|Wed|Thu|Fri|Sat|Sun), (\d{2}) (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) (\d{4}) (\d{2}):(\d{2}):(\d{2}) ([+-]\d{4}|GMT|UT)$/.exec(value);
  if (!match) return NaN;
  const [, weekdayName, dayText, monthName, yearText, hourText, minuteText, secondText, zone] = match;
  const year = Number(yearText);
  const month = MONTHS.indexOf(monthName) + 1;
  const day = Number(dayText);
  const hour = Number(hourText);
  const minute = Number(minuteText);
  const second = Number(secondText);
  if (year < 1000 || hour > 23 || minute > 59 || second > 59) return NaN;
  let parsed;
  try {
    parsed = parseDate(`${yearText}-${String(month).padStart(2, '0')}-${dayText}`);
  } catch {
    return NaN;
  }
  if (WEEKDAYS[parsed.weekday] !== weekdayName) return NaN;
  let offsetMinutes = 0;
  if (zone !== 'GMT' && zone !== 'UT') {
    const offsetHour = Number(zone.slice(1, 3));
    const offsetMinute = Number(zone.slice(3, 5));
    if (offsetHour > 14 || offsetMinute > 59) return NaN;
    offsetMinutes = (zone[0] === '-' ? -1 : 1) * (offsetHour * 60 + offsetMinute);
  }
  return Date.UTC(year, month - 1, day, hour, minute, second) - offsetMinutes * 60 * 1000;
}

function decodeXmlText(value, file) {
  return value.replace(/&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos);/g, (whole, entity) => {
    if (entity[0] !== '#') {
      return { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }[entity];
    }
    const codePoint = entity[1] === 'x' ? parseInt(entity.slice(2), 16) : Number(entity.slice(1));
    const valid = codePoint === 0x9 || codePoint === 0xa || codePoint === 0xd
      || (codePoint >= 0x20 && codePoint <= 0xd7ff)
      || (codePoint >= 0xe000 && codePoint <= 0xfffd)
      || (codePoint >= 0x10000 && codePoint <= 0x10ffff);
    if (!valid) fail(`${file}: character reference ${whole} is not valid XML`);
    return String.fromCodePoint(codePoint);
  });
}

// Hand-written feed items are kept verbatim, so restrict them to the simple
// shape the site uses: one each of title, link, guid, pubDate, description,
// text only, indented by 6 spaces. Anything else fails instead of emitting
// malformed XML into the feed.
function parseFeedItem(item) {
  const file = 'feed.xml';
  if (/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/.test(item)
    || /&(?!(?:amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);)/.test(item)
    || item.includes(']]>')) {
    fail(`${file}: item between the posts markers contains invalid XML`);
  }
  const fields = new Map();
  let rest = item.slice('    <item>\n'.length, -'    </item>\n'.length);
  while (rest !== '') {
    const match = /^      <(title|link|guid|pubDate|description)(?: isPermaLink="(?:true|false)")?>([^<]*)<\/\1>\n/.exec(rest);
    if (!match || (match[0].includes('isPermaLink') && match[1] !== 'guid')) {
      fail(`${file}: items between the posts markers must be title, link, guid, pubDate and description text elements indented by 6 spaces`);
    }
    if (fields.has(match[1])) fail(`${file}: item between the posts markers has two <${match[1]}> elements`);
    fields.set(match[1], decodeXmlText(match[2], file));
    rest = rest.slice(match[0].length);
  }
  for (const field of ['title', 'link', 'guid', 'pubDate', 'description']) {
    if (!fields.has(field) || fields.get(field).trim() === '') {
      fail(`${file}: item between the posts markers needs a non-empty <${field}>`);
    }
  }
  return fields;
}

function feedItems(posts, currentRegion) {
  const generatedUrls = new Set(posts.map(postUrl));
  const kept = [];
  const guids = new Set();
  let rest = currentRegion;
  while (rest.trim() !== '') {
    const match = /^    <item>\n[\s\S]*?\n    <\/item>\n/.exec(rest);
    if (!match) {
      fail('feed.xml: unexpected content between the posts markers, expected only <item> blocks indented by 4 spaces');
    }
    const [item] = match;
    rest = rest.slice(item.length);
    const fields = parseFeedItem(item);
    const link = fields.get('link').trim();
    const guid = fields.get('guid').trim();
    // Generated items have link and GUID both equal to the post URL. Match
    // the URL shape, not just current posts, so removing or renaming a post
    // also removes its old feed item instead of keeping it as hand-written.
    const blogUrl = new RegExp(`^${SITE.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/blogs/[a-z0-9]+(?:-[a-z0-9]+)*/$`);
    if (link === guid && blogUrl.test(link)) continue;
    const instant = parseFeedDate(fields.get('pubDate').trim());
    if (Number.isNaN(instant)) {
      fail('feed.xml: hand-written item between the posts markers needs a valid RFC 822 <pubDate>');
    }
    if (guids.has(guid) || generatedUrls.has(guid)) {
      fail('feed.xml: hand-written item between the posts markers needs a unique <guid>');
    }
    guids.add(guid);
    kept.push({ instant, text: item.slice(0, -1) });
  }
  const generated = posts.map((post) => ({ instant: feedInstant(post), text: feedBlogItem(post) }));
  // Newest first across both kinds. The sort is stable, so equal instants
  // keep hand-written items ahead of a blog item published at the same time.
  return [...kept, ...generated]
    .sort((a, b) => b.instant - a.instant)
    .map((item) => item.text)
    .join('\n');
}

function sitemapUrls(posts) {
  const newest = newestFirst(posts)[0];
  const lines = [`  <url><loc>${SITE}/blogs/</loc><lastmod>${newest.date}</lastmod></url>`];
  for (const post of oldestFirst(posts)) {
    lines.push(`  <url><loc>${postUrl(post)}</loc><lastmod>${post.date}</lastmod></url>`);
  }
  return lines.join('\n');
}

function llmsLines(posts) {
  return newestFirst(posts).map((post) => (
    `- [${escapeMarkdownTitle(post.title)}](${postUrl(post)}) (${post.date}): ${post.llmsDescription}`
  )).join('\n');
}

const BEGIN_NOTE = 'generated from posts.json by generate-posts.mjs, do not edit by hand';
const FEED_BEGIN_NOTE = 'blog items generated from posts.json by generate-posts.mjs; hand-written items here are kept and sorted by date';

// Replace the region between the marker lines. The marker lines themselves
// (indentation included) are part of the match, so a missing, duplicated or
// reordered marker fails loudly instead of rewriting the wrong text.

function replaceRegion(content, file, indent, body, note = BEGIN_NOTE) {
  const begin = `${indent}<!-- posts:begin ${note} -->`;
  const end = `${indent}<!-- posts:end -->`;
  return replaceBetween(content, file, `${begin}\n`, `\n${end}`, body);
}

// exactOnce is for markers, which must be unique in the file. The JSON-LD
// anchors pass false: another array field after blogPost would legitimately
// repeat the closing anchor, and the first one after the opening is the end
// of the generated array (generated lines are single-line and indented).
function replaceBetween(content, file, before, after, body, exactOnce = true) {
  if (content.includes('\r')) fail(`${file}: CRLF line endings, convert the file to LF`);
  const start = content.indexOf(before);
  if (start === -1 || (exactOnce && content.indexOf(before, start + 1) !== -1)) {
    fail(`${file}: expected ${exactOnce ? 'exactly one' : 'a'} "${before.trim()}" marker`);
  }
  const bodyStart = start + before.length;
  const end = content.indexOf(after, bodyStart);
  if (end === -1 || (exactOnce && (content.indexOf(after) !== end || content.indexOf(after, end + 1) !== -1))) {
    fail(`${file}: expected ${exactOnce ? 'exactly one' : 'a'} "${after.trim()}" marker after the begin marker`);
  }
  return { content: content.slice(0, bodyStart) + body + content.slice(end), region: content.slice(bodyStart, end) };
}

function regionOf(content, file, indent, note = BEGIN_NOTE) {
  const begin = `${indent}<!-- posts:begin ${note} -->\n`;
  const end = `\n${indent}<!-- posts:end -->`;
  return replaceBetween(content, file, begin, end, '').region + '\n';
}

function updateBlogsIndex(content, posts) {
  const file = 'blogs/index.html';
  let next = replaceRegion(content, file, '            ', blogListItems(posts, { heading: 'h2', hrefPrefix: '' })).content;

  const scriptPattern = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/g;
  const scripts = [...next.matchAll(scriptPattern)];
  if (scripts.length !== 1) fail(`${file}: expected exactly one JSON-LD script`);
  const [script] = scripts;
  const updatedScriptBody = replaceBetween(
    script[1], file, '  "blogPost": [\n', '\n  ]', blogPostJsonLd(posts), false,
  ).content;
  try {
    JSON.parse(updatedScriptBody);
  } catch (error) {
    fail(`${file}: generated JSON-LD does not parse: ${error.message}`);
  }
  next = next.slice(0, script.index)
    + `<script type="application/ld+json">${updatedScriptBody}</script>`
    + next.slice(script.index + script[0].length);

  // The CSP pins this inline script by hash, so recompute it. When the
  // generated JSON-LD is unchanged the hash comes out identical.
  const hash = createHash('sha256').update(updatedScriptBody, 'utf8').digest('base64');
  const cspPattern = /<meta http-equiv="Content-Security-Policy" content="([^"]*)">/g;
  const csps = [...next.matchAll(cspPattern)];
  if (csps.length !== 1) fail(`${file}: expected exactly one Content-Security-Policy meta tag`);
  const [csp] = csps;
  const hashes = csp[1].match(/'sha256-[A-Za-z0-9+/=]+'/g) ?? [];
  if (hashes.length !== 1) {
    fail(`${file}: CSP has ${hashes.length} sha256 hashes, expected exactly one for the JSON-LD script`);
  }
  const updatedCsp = csp[0].replace(/'sha256-[A-Za-z0-9+/=]+'/, `'sha256-${hash}'`);
  return next.slice(0, csp.index) + updatedCsp + next.slice(csp.index + csp[0].length);
}

function main() {
  const check = process.argv.includes('--check');
  const unknown = process.argv.slice(2).filter((arg) => arg !== '--check');
  if (unknown.length > 0) fail(`unknown argument "${unknown[0]}", usage: node generate-posts.mjs [--check]`);

  const posts = loadPosts();
  const read = (file) => readFileSync(join(root, file), 'utf8');

  // Compute every file before writing any, so a failure leaves the tree as
  // it was instead of half-regenerated.
  const feed = read('feed.xml');
  const outputs = new Map([
    ['index.html', replaceRegion(read('index.html'), 'index.html', '            ',
      blogListItems(posts, { heading: 'h3', hrefPrefix: 'blogs/' })).content],
    ['blogs/index.html', updateBlogsIndex(read('blogs/index.html'), posts)],
    ['feed.xml', replaceRegion(feed, 'feed.xml', '    ',
      feedItems(posts, regionOf(feed, 'feed.xml', '    ', FEED_BEGIN_NOTE)), FEED_BEGIN_NOTE).content],
    ['sitemap.xml', replaceRegion(read('sitemap.xml'), 'sitemap.xml', '  ', sitemapUrls(posts)).content],
    ['llms-full.txt', replaceRegion(read('llms-full.txt'), 'llms-full.txt', '', llmsLines(posts)).content],
  ]);

  const changed = [...outputs].filter(([file, content]) => content !== read(file)).map(([file]) => file);
  if (check) {
    if (changed.length > 0) {
      fail(`out of date: ${changed.join(', ')}. Run: node generate-posts.mjs`);
    }
    console.log('posts: all generated regions are up to date');
    return;
  }
  for (const file of changed) writeFileSync(join(root, file), outputs.get(file));
  console.log(changed.length > 0 ? `posts: updated ${changed.join(', ')}` : 'posts: already up to date');
}

try {
  main();
} catch (error) {
  console.error(`generate-posts: ${error.message}`);
  process.exitCode = 1;
}
