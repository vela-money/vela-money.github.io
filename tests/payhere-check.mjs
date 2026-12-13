// Checks the PayHere signing code (supabase/functions/_shared/payhere.ts) against Node's own MD5.
// Run: node tests/payhere-check.mjs
import { createHash } from 'node:crypto';
import { md5, checkoutHash, notifySig, money, sameText, priceFor } from '../supabase/functions/_shared/payhere.ts';

const nodeMd5 = (s) => createHash('md5').update(s, 'utf8').digest('hex');
let fail = 0;
const check = (name, ok) => { if (!ok) { fail++; console.log('FAIL', name); } };

const samples = ['', 'a', 'abc', 'message digest', 'The quick brown fox jumps over the lazy dog', 'x'.repeat(55), 'y'.repeat(56), 'z'.repeat(64), 'q'.repeat(1000), 'Rs. 2,990 ශ්‍රී ලංකා 💳'];
for (const s of samples) check(`md5 of ${s.length} chars`, md5(s) === nodeMd5(s));
for (let i = 0; i < 300; i++) { const s = Math.random().toString(36).repeat(i % 7 + 1).slice(0, i); check(`md5 random ${i}`, md5(s) === nodeMd5(s)); }

check('money 2990', money(2990) === '2990.00');
check('money 300', money('300') === '300.00');
check('Sri Lanka prices', JSON.stringify(priceFor('LK', 'month')) === '{"amount":249,"currency":"LKR"}' && priceFor('LK', 'year').amount === 2690);
check('other countries', JSON.stringify(priceFor('WORLD', 'year')) === '{"amount":14.99,"currency":"USD"}' && priceFor('GB', 'month').amount === 1.49 && priceFor('', 'month').currency === 'USD');
check('money 1.49', money(1.49) === '1.49' && money(14.99) === '14.99');

const secret = 'test-secret-123';
const up = (s) => s.toUpperCase();
check('checkout hash', checkoutHash('1211149', 'V123', 2990, 'LKR', secret) === up(nodeMd5('1211149' + 'V123' + '2990.00' + 'LKR' + up(nodeMd5(secret)))));
check('notify sig', notifySig('1211149', 'V123', '2990.00', 'LKR', '2', secret) === up(nodeMd5('1211149V1232990.00LKR2' + up(nodeMd5(secret)))));
check('same text', sameText('ABC', 'ABC') && !sameText('ABC', 'ABD') && !sameText('AB', 'ABC'));

console.log(fail ? `PayHere check: ${fail} failed` : `PayHere check: all passed (${samples.length + 308} checks)`);
process.exit(fail ? 1 : 0);
