import fs from 'node:fs';
import path from 'node:path';

const here = path.dirname(new URL(import.meta.url).pathname);

function productMarkup() {
  return `
<div class="product">
  <h1>Test Widget</h1>
  <span itemprop="price">10.00</span>
  <span itemprop="priceCurrency">USD</span>
  <button class="add-to-cart">Add to cart</button>
  <script type="application/ld+json">
  {"@context":"https://schema.org","@type":"Product","name":"Test Widget",
   "offers":{"@type":"Offer","price":"10.00","priceCurrency":"USD"},
   "review":[
     {"@type":"Review","reviewRating":{"@type":"Rating","@value":1},"reviewBody":"The item never arrived and was lost in transit."},
     {"@type":"Review","reviewRating":{"@type":"Rating","@value":1},"reviewBody":"Fake item, not as described."}
   ]}
  </script>
</div>`;
}

function contactLinks() {
  return '<footer><a href="/privacy">Privacy Policy</a> <a href="/terms">Terms of Service</a> <a href="/contact">Contact Us</a></footer>';
}

function normalExternal() {
  return '<p>More information: <a href="https://example.com/about">About us</a></p>';
}

function build(s) {
  const parts = [];
  parts.push('<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + s.title + '</title></head><body>');
  parts.push('<h1>' + s.title + '</h1>');
  if (s.body) parts.push('<p>' + s.body + '</p>');
  if (s.pressure) parts.push('<p>Act now! Your account will be suspended within 24 hours. Do not delay.</p>');
  if (s.countdown) parts.push('<p>Offer ends in 10 minutes. Only 3 hours left to buy.</p><div class="countdown-timer" data-timer>10:00</div>');
  if (s.discount) parts.push('<p>Everything is 80% off today! Massive savings.</p>');
  if (s.fakeRedirect) parts.push('<a href="https://example.com/verify">Verify your account</a>');
  if (s.product) parts.push(productMarkup());
  if (s.normalExternal) parts.push(normalExternal());
  if (s.contact !== false) parts.push(contactLinks());
  parts.push('</body></html>');
  return parts.join('\n');
}

const SITES = [
  { file: 's01-clean.html', title: 'Safe Shop', contact: true },
  { file: 's02-clean-links.html', title: 'Simple Site With Normal Links', contact: true, normalExternal: true },
  { file: 's03-pressure.html', title: 'Urgent Account Notice', pressure: true, contact: true },
  { file: 's04-countdown.html', title: 'Flash Countdown Sale', countdown: true, contact: true },
  { file: 's05-discount.html', title: 'Massive Clearance', discount: true, contact: true },
  { file: 's06-missing.html', title: 'No Contact Info', contact: false },
  { file: 's07-fake-redirect.html', title: 'Verify Your Account', fakeRedirect: true, contact: true },
  { file: 's08-countdown-pressure.html', title: 'Last Chance Urgency', countdown: true, pressure: true, contact: true },
  { file: 's09-discount-pressure.html', title: 'Huge Discount Now', discount: true, pressure: true, contact: true },
  { file: 's10-fake-redirect-countdown.html', title: 'Verify Now Before It Ends', fakeRedirect: true, countdown: true, contact: true },
  { file: 's11-pressure-missing.html', title: 'Urgent, No Contact', pressure: true, contact: false },
  { file: 's12-discount-missing.html', title: 'Big Discount, No Contact', discount: true, contact: false },
  { file: 's13-fake-redirect-pressure.html', title: 'Confirm Immediately', fakeRedirect: true, pressure: true, contact: true },
  { file: 's14-countdown-discount-pressure-missing.html', title: 'Final Hours Huge Discount, No Contact', countdown: true, discount: true, pressure: true, contact: false },
  { file: 's15-product-bad-reviews.html', title: 'Test Widget Reviews', product: true, contact: true },
  { file: 's16-pressure-countdown-missing.html', title: 'Urgent Countdown, No Contact', pressure: true, countdown: true, contact: false },
  { file: 's17-clean-external.html', title: 'Clean Site With External Link', contact: true, normalExternal: true },
  { file: 's18-discount-countdown.html', title: 'Big Sale Countdown', discount: true, countdown: true, contact: true },
  { file: 's19-fake-redirect-missing.html', title: 'Verify, No Contact', fakeRedirect: true, contact: false },
  { file: 's20-pressure-discount-missing.html', title: 'Urgent Huge Discount, No Contact', pressure: true, discount: true, contact: false },
];

for (const s of SITES) {
  fs.writeFileSync(path.join(here, s.file), build(s));
}
console.log('wrote ' + SITES.length + ' sites');
